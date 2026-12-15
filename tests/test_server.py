import json
import os
import threading
import unittest
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from unittest.mock import patch

import server


def sample_rows():
    return [{"id": 1, "source": "The patient experienced rhinorrhea."}]


def response(rows=None, status="completed"):
    if rows is None:
        rows = [{"id": 1, "parent": "A runny nose.", "kid": "A runny nose."}]
    return {"status": status, "output": [{"type": "message", "content": [
        {"type": "output_text", "text": json.dumps({"rows": rows})}]}]}


class ProviderTests(unittest.TestCase):
    def test_valid_request(self):
        self.assertEqual(server.validate_request({"consent": True, "rows": sample_rows()}), sample_rows())

    def test_reject_invalid_requests(self):
        examples = [None, {"rows": sample_rows()}, {"consent": False, "rows": sample_rows()},
                    {"consent": True, "rows": []}, {"consent": True, "rows": [{"id": True, "source": "text"}]},
                    {"consent": True, "rows": sample_rows()*2}, {"consent": True, "rows": [{"id": 1, "source": "x\ny"}]},
                    {"consent": True, "rows": [{"id": 1, "source": "x"*1001}]},
                    {"consent": True, "rows": sample_rows(), "extra": "not allowed"}]
        for data in examples:
            with self.subTest(data=data), self.assertRaises(server.InvalidRequest):
                server.validate_request(data)

    def test_response_parsing(self):
        result = server.parse_provider_output(response(), sample_rows())
        self.assertEqual(result["rows"][0]["id"], 1)

    def test_reject_incomplete_or_wrong_order(self):
        for payload in [response(status="incomplete"), response(rows=[]),
                        response(rows=[{"id": 2, "parent": "a", "kid": "b"}]),
                        {"status": "completed", "output": [{"type": "message", "content": [{"type": "refusal"}]}]},
                        {"status": "completed", "output": []}]:
            with self.subTest(payload=payload), self.assertRaises(server.ProviderError):
                server.parse_provider_output(payload, sample_rows())

    def test_provider_payload_is_structured_and_not_stored(self):
        from unittest.mock import MagicMock
        fake = MagicMock()
        fake.__enter__.return_value.read.return_value = json.dumps(response()).encode()
        with patch.object(server, "urlopen", return_value=fake) as call:
            result = server.explain(sample_rows(), "fake-test-key", "mock-model")
        self.assertEqual(result["rows"][0]["id"], 1)
        req = call.call_args.args[0]
        body = json.loads(req.data)
        self.assertEqual(req.full_url, server.API_URL)
        self.assertIs(body["store"], False)
        self.assertIs(body["text"]["format"]["strict"], True)
        self.assertEqual(json.loads(body["input"])["rows"], sample_rows())
        self.assertEqual(body["model"], "mock-model")


class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def get(self, path, headers=None):
        return urlopen(Request(self.base + path, headers=headers or {}), timeout=3)

    def post(self, data, origin=None):
        return urlopen(Request(self.base + "/api/explain", data=json.dumps(data).encode(),
                               headers={"Content-Type": "application/json", "Origin": origin or self.base},
                               method="POST"), timeout=3)

    def test_static_asset_and_security_headers(self):
        with self.get("/") as r:
            self.assertIn(b"ClarityCare", r.read())
            self.assertIn("default-src 'self'",r.headers["Content-Security-Policy"])
            self.assertEqual(r.headers["Cache-Control"],"no-store")
        with self.get("/src/engine.js") as r:
            self.assertIn("javascript",r.headers["Content-Type"])

    def test_cannot_read_internal_files(self):
        for path in ["/server.py","/.env","/../server.py","/tests/test_server.py"]:
            with self.subTest(path=path),self.assertRaises(HTTPError) as e:
                self.get(path)
            self.assertEqual(e.exception.code,404)

    def test_unconfigured_ai(self):
        with patch.dict(os.environ,{"OPENAI_API_KEY":""}):
            with self.get("/api/config") as r:
                self.assertEqual(json.load(r),{"aiEnabled":False})
            with self.assertRaises(HTTPError) as e:
                self.post({"consent":True,"rows":sample_rows()})
            self.assertEqual(e.exception.code,503)

    def test_origin_and_host_guard(self):
        with self.assertRaises(HTTPError) as e:
            self.post({},origin="http://other.example")
        self.assertEqual(e.exception.code,403)
        with self.assertRaises(HTTPError) as e:
            self.get("/",headers={"Host":"untrusted.example"})
        self.assertEqual(e.exception.code,403)

    def test_configured_mocked_ai_roundtrip(self):
        with patch.dict(os.environ,{"OPENAI_API_KEY":"fake-test-key"}),patch.object(server,"explain",return_value={"rows":[{"id":1,"parent":"Runny nose.","kid":"Runny nose."}]}) as mock:
            with self.get("/api/config") as r:
                self.assertEqual(json.load(r),{"aiEnabled":True})
            with self.post({"consent":True,"rows":sample_rows()}) as r:
                self.assertEqual(json.load(r)["rows"][0]["id"],1)
            mock.assert_called_once()

    def test_missing_consent_and_provider_failure(self):
        with patch.dict(os.environ,{"OPENAI_API_KEY":"fake-test-key"}):
            with self.assertRaises(HTTPError) as e:
                self.post({"consent":False,"rows":sample_rows()})
            self.assertEqual(e.exception.code,400)
            with patch.object(server,"explain",side_effect=server.ProviderError("mock")):
                with self.assertRaises(HTTPError) as e:
                    self.post({"consent":True,"rows":sample_rows()})
                self.assertEqual(e.exception.code,502)


if __name__ == "__main__":
    unittest.main()
