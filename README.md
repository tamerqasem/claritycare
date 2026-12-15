# ClarityCare

### Medical notes, made clearer.

**Live website:** [Launch ClarityCare](https://tamerqasem.github.io/claritycare/) — open directly in your browser, no download, account, or API key required.

ClarityCare is an educational health-literacy prototype that turns English hospital discharge notes and lab descriptions into two source-grounded explanations: a plain-English version for parents and an approachable version for children, with illustrative metaphors.

It is not a clinical decision-making tool. It does not diagnose, interpret personal lab results, recommend treatment, or certify medical accuracy. Use fictional or de-identified examples only. Always review explanations against original instructions with a healthcare professional.

## Features

- **Two audiences:** plain language for parents; friendlier terminology and visual analogy cards for kids.
- **Local glossary:** controlled, deterministic term replacement. No account, API key, dependencies, or network request containing your note.
- **Optional AI-assisted mode:** a locally hosted Python API requests structured, line-aligned drafts from OpenAI only after explicit consent. Invalid or unavailable responses fall back to local wording.
- **Source protection:** heuristics flag clinical instructions, medication language, numbers, measurements, negations, uncertainty, and follow-up details. Flagged lines are copied verbatim in both explanations.
- **Traceability:** every nonempty source line is represented, with a line-by-line comparison and the full original note.
- **Readability analytics:** estimated Flesch–Kincaid grade level and reading ease, with original-versus-explanation comparisons.
- **Interactive workflow:** paste text, upload a UTF-8 .txt file, choose a fictional sample, copy a view, or download a text report.
- **Privacy-first:** local notes remain in browser memory; no analytics, account system, or persistence.

## How to use the live website

1. Open [ClarityCare](https://tamerqasem.github.io/claritycare/).
2. Try a fictional sample, paste a synthetic/de-identified note, or upload a .txt file.
3. Click **Simplify note**.
4. Switch between **For parents**, **For kids**, and **Source check**.
5. Copy an explanation or download the complete report.

The live app uses local glossary mode. Optional AI assistance is available when running the Python server on your own computer.

## Run locally (optional)

Requirements: Python 3.10+ and a modern browser. Node.js 20+ is only needed for JavaScript tests.

```bash
git clone https://github.com/tamerqasem/claritycare.git
cd claritycare
python3 server.py
```

On Windows, use `python server.py` or `py server.py`.

Open **http://127.0.0.1:8000** in a browser. A fictional sample is loaded automatically. Choose another sample or paste your own synthetic/de-identified text, select **Simplify note**, then explore the Parents, Kids and Source check tabs.

Change the port with `python3 server.py --port 8080`. Stop with Ctrl+C.

### GitHub Pages deployment

The live website is already deployed on GitHub Pages from the `main` branch and repository root. The local glossary runs entirely in the browser. Future pushes to `main` trigger automatic redeployment.

GitHub Pages serves only static files. The optional AI backend is not hosted there. Do not add API keys to frontend code or repository secrets for the static demo.

## Optional: enable AI-assisted drafts

The app works without an API key. To try actual AI-generated language, use an OpenAI API key configured on your local computer. A paid API account may be required; API usage may incur charges.

macOS/Linux:

```bash
export OPENAI_API_KEY="your-key-here"
export OPENAI_MODEL="gpt-4.1-mini"  # optional; select a supported model on your account
python3 server.py
```

Windows PowerShell:

```powershell
$env:OPENAI_API_KEY = "your-key-here"
$env:OPENAI_MODEL = "gpt-4.1-mini"
python server.py
```

Open the local URL, choose **AI-assisted draft**, and explicitly confirm that the note is fictional or de-identified. Keep your key private and never commit it. Restart the server after changing environment variables.

The backend calls the [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create) using [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs). It sends only eligible descriptive lines, not flagged clinical instructions, and sets `store: false`. This setting is not a guarantee of zero provider retention. Do not send any protected health information or identifiers. The local server is loopback-only and is not configured for public AI hosting.

## How the pipeline works

```text
                Original English note
                         |
              Source line segmentation
                         |
               Heuristic risk detection
                  /                  \
         Flagged source lines       Eligible lines
           (immutable copies)            |
                  |              Local glossary / optional AI
                  |                  |
                  +----- Source-aligned outputs -----+
                            |                       |
                        Parent view              Child view
                            |                       |
                     Readability & exact-retention checks
                                    |
                            Source comparison
```

1. Segment input by nonempty lines, preserving each original line and the full unmodified note.
2. Flag high-risk patterns and clinical sections. Preserve flagged lines exactly.
3. In local mode, rewrite recognized terms using audience-specific glossary rules. Unknown terms remain unchanged.
4. In AI mode, request one parent and one child rewrite per eligible source ID using a strict JSON schema. Reject malformed output, duplicate/missing IDs, new numeric tokens, and newly detected risk patterns; retain local output as a fallback.
5. Compare row completeness, exact preservation of flagged lines, and numeric token equality.
6. Compute estimated readability and display clearly labeled illustrative metaphors. The reader can inspect every source line.

### Metrics

Flesch–Kincaid Grade Level:

`0.39 × (words / sentences) + 11.8 × (syllables / words) − 15.59`

Flesch Reading Ease:

`206.835 − 1.015 × (words / sentences) − 84.6 × (syllables / words)`

The app uses approximate syllable counts and sentence segmentation. Scores can be below 0 or above 100 for very short or unusual text. The UI floors negative grade estimates at 0 for display; downloaded reports and tests retain the raw calculation. Scores cover the entire audience output, including protected lines, so a child-friendly draft may still score above the intended reading level. Neither metric measures medical accuracy.

## Evaluation and testing

Run the regression suite and the labeled synthetic evaluation from the repository root:

```bash
npm test
python -m unittest discover -s tests -p "test_*.py" -v
npm run eval
```

The initial local verification produced **35 passing JavaScript tests and 11 passing Python tests**. The evaluation used 20 manually labeled, invented lines (15 required exact preservation and 5 descriptive controls). Results:

| Synthetic check | Result |
| --- | ---: |
| Required exact lines retained in both views | 15/15 |
| Detector true positives / false negatives | 15 / 0 |
| Detector true negatives / false positives | 5 / 0 |
| Detection precision / recall on this fixture set | 100% / 100% |

These numbers describe only the included, small regression fixture set. They do **not** demonstrate real-world warning-detection accuracy or clinical fact-checking.

Readability estimates on the three fictional sample notes:

| Sample | Source grade | Parent grade | Kid grade | Flagged lines retained |
| --- | ---: | ---: | ---: | ---: |
| Discharge note | 10.8 | 7.6 | 7.2 | 3/3 |
| Lab description | 7.5 | 5.8 | 6.1 | 2/2 |
| Clinic summary | 9.8 | 5.5 | 3.1 | 2/2 |

A Playwright browser smoke suite exercises the initial state, samples, keyboard tabs, source inspection, copy, report download, file input, mock AI consent and fallback, content escaping, and mobile layout. Install browser tooling to run it:

```bash
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

On Linux CI machines, use `python -m playwright install --with-deps chromium`. If you have a supported local Chromium executable, set `CHROMIUM_PATH`. GitHub Actions runs the regression, synthetic evaluation and browser suite on pushes and pull requests. Live OpenAI requests are deliberately not part of CI: the API contract and failures are tested using mocked responses.

## Project structure

```text
claritycare/
├── index.html                  # Accessible responsive web interface
├── assets/
│   ├── styles.css
│   └── favicon.png
├── src/
│   ├── app.js                  # UI, report export, optional AI orchestration
│   ├── engine.js               # NLP rules, readability, audit and AI guards
│   └── samples.js              # Synthetic demo notes
├── server.py                   # Loopback HTTP server and optional AI endpoint
├── tests/
│   ├── fixtures.js             # Hand-labeled synthetic safety cases
│   ├── engine.test.js          # NLP and safety regression tests
│   ├── evaluate.js             # Reproducible labeled evaluation
│   ├── test_server.py          # HTTP and provider integration tests (mocked)
│   └── browser_smoke.py        # Desktop/mobile browser workflow tests
├── .github/workflows/ci.yml     # Continuous integration
├── package.json
└── README.md
```

## Responsible AI and limitations

- This is a deliberately conservative educational prototype, not a medical device, clinical translator or validated factuality system.
- Rule-based detection can miss medication wording, context-dependent warnings and unfamiliar clinical abbreviations. Exact copies and full-source visibility reduce omission risk but cannot eliminate it.
- The rule-based mode covers a curated glossary and does not fully paraphrase arbitrary medical prose. It may preserve dense terminology rather than guess.
- Structured AI generation can still distort meaning or introduce unsupported facts that lexical and numeric checks cannot identify. All AI output is labeled as a draft. Clinician review is required.
- Metaphors are illustrations, not literal descriptions, diagnoses or treatment instructions.
- Use only fictional or de-identified English text, with up to 12,000 characters and 100 nonempty lines. Do not use the tool for personal clinical decisions, emergencies, real-patient workflows, or as a substitute for professional health advice.
- Real-world deployment would require expert clinical review, a diverse independently labeled evaluation set, user comprehension studies, privacy/security assessment and appropriate regulatory review.

## References

- [CDC — Plain language materials and resources](https://www.cdc.gov/health-literacy/php/develop-materials/plain-language.html)
- [CDC — Everyday Words for Public Health Communication](https://www.cdc.gov/ccindex/everydaywords/about.html)
- [MedlinePlus — Complete blood count](https://medlineplus.gov/lab-tests/complete-blood-count-cbc/)
- [Model Systems Knowledge Translation Center — Writing and Testing Plain Language](https://msktc.org/sites/default/files/2022-06/MSKTC_Plain_Lang_Tool_508.pdf)
- [OpenAI — Responses API and structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

## Portfolio skills demonstrated

Controlled text generation and prompt engineering, rule-based NLP, Flesch–Kincaid readability scoring, structured LLM outputs, exact-source regression evaluation, safe failure handling, privacy-conscious design, responsive frontend development, Python HTTP APIs, browser automation testing and CI.
