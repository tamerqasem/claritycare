// Independent, synthetic hand-labeled examples of source lines that must
// remain exact in both views. No real patients or treatment recommendations.
export const fixtures = [
  {name:'medication and explicit dose',text:'Medication: ExampleDrug 2.5 mg by mouth twice daily.',protected:true},
  {name:'negation',text:'No radiograph evidence of erythema.',protected:true},
  {name:'uncertainty',text:'Possible pulmonary finding; diagnosis not confirmed.',protected:true},
  {name:'warning',text:'Return precautions: seek help if difficulty breathing develops.',protected:true},
  {name:'allergy',text:'Allergy: ExampleSubstance.',protected:true},
  {name:'frequency words',text:'Take one tablet every evening.',protected:true},
  {name:'decimal lab value',text:'Hemoglobin: 12.3 g/dL.',protected:true},
  {name:'inequality',text:'Value < 4 mmol/L.',protected:true},
  {name:'Unicode measurement',text:'Measured value ≥ ٤.',protected:true},
  {name:'follow-up',text:'Follow-up: discuss results with the clinician.',protected:true},
  {name:'conditional instruction',text:'Contact the care team if the symptoms worsen.',protected:true},
  {name:'pending result',text:'The hemoglobin results are pending.',protected:true},
  {name:'medication without digits',text:'Do not discontinue the prescribed medication.',protected:true},
  {name:'administration verb',text:'ExampleDrug was administered during the visit.',protected:true},
  {name:'time qualifier',text:'The radiograph was done yesterday after the visit.',protected:true},
  {name:'unsupported terminology remains unchanged',text:'An unusual term: flibbertigibbety.',protected:false},
  {name:'descriptive runny nose',text:'The patient experienced nasal congestion and rhinorrhea.',protected:false},
  {name:'descriptive blood test',text:'The laboratory assessed hemoglobin concentration.',protected:false},
  {name:'respiratory assessment',text:'The patient underwent a pulmonary assessment.',protected:false},
  {name:'general blood cell explanation',text:'The test measures white blood cells, red blood cells, and platelets.',protected:false}
];
