import React, { useState } from 'react';
import { ChevronRight, ChevronLeft, AlertCircle, FileText, Heart } from 'lucide-react';

const PregnancyAssessment = () => {
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState({});
  const [showReport, setShowReport] = useState(false);

  const questions = [
    {
      id: 'lastPeriod',
      question: 'When was the first day of your last menstrual period?',
      type: 'select',
      options: [
        'Less than 4 weeks ago',
        '4-5 weeks ago',
        '5-6 weeks ago',
        '6-8 weeks ago',
        'More than 8 weeks ago',
        'I don\'t remember/Not sure'
      ]
    },
    {
      id: 'cycleRegularity',
      question: 'Are your menstrual cycles typically regular?',
      type: 'select',
      options: [
        'Yes, very regular (same number of days each cycle)',
        'Mostly regular (within 2-3 days variation)',
        'Somewhat irregular (varies by 4-7 days)',
        'Very irregular (varies by more than a week)',
        'I don\'t track my cycles'
      ]
    },
    {
      id: 'cycleLength',
      question: 'What is your typical cycle length (from first day of period to first day of next period)?',
      type: 'select',
      options: [
        '21-24 days',
        '25-28 days',
        '29-32 days',
        '33-35 days',
        'More than 35 days',
        'Varies significantly/Not sure'
      ]
    },
    {
      id: 'periodLate',
      question: 'Is your period currently late?',
      type: 'select',
      options: [
        'No, not expected yet',
        'Yes, 1-3 days late',
        'Yes, 4-7 days late',
        'Yes, 1-2 weeks late',
        'Yes, more than 2 weeks late',
        'Not sure/Irregular cycles'
      ]
    },
    {
      id: 'sexualActivity',
      question: 'Have you had sexual intercourse in the last 6 weeks?',
      type: 'select',
      options: [
        'No',
        'Yes, with contraception used correctly every time',
        'Yes, with contraception but may have had issues (missed pills, etc.)',
        'Yes, withdrawal method only',
        'Yes, without any contraception',
        'Yes, using fertility awareness/rhythm method'
      ]
    },
    {
      id: 'contraceptionType',
      question: 'If you use contraception, what type? (Select all that apply)',
      type: 'multiselect',
      options: [
        'Birth control pills',
        'IUD (hormonal or copper)',
        'Condoms',
        'Implant (Nexplanon)',
        'Injection (Depo-Provera)',
        'Patch or ring',
        'Emergency contraception recently',
        'None',
        'Other barrier methods'
      ]
    },
    {
      id: 'nausea',
      question: 'Have you experienced nausea or vomiting recently?',
      type: 'select',
      options: [
        'No',
        'Mild nausea occasionally',
        'Nausea mainly in the morning',
        'Nausea throughout the day',
        'Nausea with vomiting',
        'Severe nausea and frequent vomiting'
      ]
    },
    {
      id: 'breastChanges',
      question: 'Have you noticed any breast changes?',
      type: 'select',
      options: [
        'No changes',
        'Slight tenderness (could be PMS)',
        'Noticeable tenderness and fullness',
        'Significant swelling and sensitivity',
        'Darkening of areolas',
        'Multiple changes including tenderness and darkening'
      ]
    },
    {
      id: 'fatigue',
      question: 'Have you experienced unusual fatigue?',
      type: 'select',
      options: [
        'No, normal energy levels',
        'Slightly more tired than usual',
        'Noticeably more tired',
        'Exhausted, need more sleep',
        'Extreme fatigue affecting daily activities'
      ]
    },
    {
      id: 'urination',
      question: 'Have you noticed changes in urination frequency?',
      type: 'select',
      options: [
        'No changes',
        'Slightly more frequent',
        'Noticeably more frequent',
        'Very frequent, including at night',
        'Frequent urination with other bladder symptoms'
      ]
    },
    {
      id: 'spotting',
      question: 'Have you experienced any spotting or light bleeding?',
      type: 'select',
      options: [
        'No',
        'Very light spotting once',
        'Light spotting for 1-2 days',
        'Spotting with mild cramping',
        'Light bleeding (lighter than normal period)',
        'Regular period-like bleeding'
      ]
    },
    {
      id: 'otherSymptoms',
      question: 'Any other symptoms? (Select all that apply)',
      type: 'multiselect',
      options: [
        'Food aversions or cravings',
        'Heightened sense of smell',
        'Mood swings',
        'Headaches',
        'Dizziness',
        'Constipation',
        'Metallic taste in mouth',
        'None of these'
      ]
    },
    {
      id: 'stressFactors',
      question: 'Have you experienced any of these recently?',
      type: 'multiselect',
      options: [
        'Significant stress',
        'Major weight change',
        'Intense exercise increase',
        'Illness or fever',
        'Started new medications',
        'Travel across time zones',
        'Change in sleep patterns',
        'None of these'
      ]
    },
    {
      id: 'testTaken',
      question: 'Have you taken a home pregnancy test?',
      type: 'select',
      options: [
        'No',
        'Yes, negative (before missed period)',
        'Yes, negative (after missed period)',
        'Yes, positive',
        'Yes, inconclusive/faint line',
        'Multiple tests with different results'
      ]
    },
    {
      id: 'tryingToConceive',
      question: 'Are you actively trying to conceive?',
      type: 'select',
      options: [
        'Yes, actively trying',
        'Not preventing but not actively trying',
        'No, using contraception',
        'No, not sexually active'
      ]
    }
  ];

  const handleAnswer = (answer) => {
    setAnswers({ ...answers, [questions[currentQuestion].id]: answer });
  };

  const nextQuestion = () => {
    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
    } else {
      generateReport();
    }
  };

  const prevQuestion = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion(currentQuestion - 1);
    }
  };

  const calculateProbability = () => {
    let probability = 50; // Base probability
    let factors = {
      increase: [],
      decrease: [],
      neutral: []
    };

    // Period timing
    if (answers.periodLate === 'Yes, more than 2 weeks late') {
      probability += 25;
      factors.increase.push('Period significantly late (>2 weeks)');
    } else if (answers.periodLate === 'Yes, 1-2 weeks late') {
      probability += 20;
      factors.increase.push('Period late by 1-2 weeks');
    } else if (answers.periodLate === 'Yes, 4-7 days late') {
      probability += 15;
      factors.increase.push('Period late by 4-7 days');
    } else if (answers.periodLate === 'Yes, 1-3 days late') {
      probability += 5;
      factors.increase.push('Period slightly late');
    } else if (answers.periodLate === 'No, not expected yet') {
      probability -= 15;
      factors.decrease.push('Period not yet expected');
    }

    // Sexual activity
    if (answers.sexualActivity === 'No') {
      probability = 0;
      factors.decrease.push('No sexual activity (rules out pregnancy)');
      return { probability, factors };
    } else if (answers.sexualActivity === 'Yes, without any contraception') {
      probability += 25;
      factors.increase.push('Unprotected sexual intercourse');
    } else if (answers.sexualActivity === 'Yes, withdrawal method only') {
      probability += 15;
      factors.increase.push('Only withdrawal method used');
    } else if (answers.sexualActivity === 'Yes, with contraception but may have had issues (missed pills, etc.)') {
      probability += 10;
      factors.increase.push('Potential contraception failure');
    } else if (answers.sexualActivity === 'Yes, with contraception used correctly every time') {
      probability -= 20;
      factors.decrease.push('Consistent contraception use');
    }

    // Symptoms
    if (answers.nausea?.includes('morning') || answers.nausea?.includes('vomiting')) {
      probability += 10;
      factors.increase.push('Morning sickness symptoms');
    }
    
    if (answers.breastChanges?.includes('Significant') || answers.breastChanges?.includes('Multiple')) {
      probability += 8;
      factors.increase.push('Significant breast changes');
    }
    
    if (answers.fatigue?.includes('Extreme') || answers.fatigue?.includes('Exhausted')) {
      probability += 5;
      factors.increase.push('Unusual fatigue');
    }
    
    if (answers.urination?.includes('Very frequent')) {
      probability += 5;
      factors.increase.push('Frequent urination');
    }

    // Spotting (implantation bleeding possibility)
    if (answers.spotting === 'Light spotting for 1-2 days' || answers.spotting === 'Very light spotting once') {
      probability += 5;
      factors.increase.push('Possible implantation bleeding');
    } else if (answers.spotting === 'Regular period-like bleeding') {
      probability -= 15;
      factors.decrease.push('Regular period-like bleeding');
    }

    // Test results
    if (answers.testTaken === 'Yes, positive') {
      probability = Math.max(probability, 95);
      factors.increase.push('Positive pregnancy test');
    } else if (answers.testTaken === 'Yes, negative (after missed period)') {
      probability -= 30;
      factors.decrease.push('Negative test after missed period');
    } else if (answers.testTaken === 'Yes, inconclusive/faint line') {
      probability += 10;
      factors.increase.push('Inconclusive test result');
    }

    // Stress factors
    if (answers.stressFactors?.length > 2) {
      probability -= 5;
      factors.neutral.push('Multiple stress factors that could affect cycle');
    }

    // Contraception type
    if (answers.contraceptionType?.includes('IUD (hormonal or copper)')) {
      probability -= 25;
      factors.decrease.push('IUD contraception (99%+ effective)');
    } else if (answers.contraceptionType?.includes('Implant (Nexplanon)')) {
      probability -= 25;
      factors.decrease.push('Implant contraception (99%+ effective)');
    }

    // Keep probability in valid range
    probability = Math.max(0, Math.min(100, probability));

    return { probability, factors };
  };

  const generateReport = () => {
    setShowReport(true);
  };

  const { probability, factors } = showReport ? calculateProbability() : { probability: 0, factors: {} };

  const getProbabilityColor = (prob) => {
    if (prob < 20) return 'text-green-600';
    if (prob < 40) return 'text-yellow-600';
    if (prob < 60) return 'text-orange-500';
    if (prob < 80) return 'text-orange-600';
    return 'text-red-600';
  };

  const getProbabilityDescription = (prob) => {
    if (prob === 0) return 'No possibility of pregnancy';
    if (prob < 20) return 'Very low probability';
    if (prob < 40) return 'Low probability';
    if (prob < 60) return 'Moderate probability';
    if (prob < 80) return 'High probability';
    return 'Very high probability';
  };

  if (showReport) {
    return (
      <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-2 flex items-center">
            <FileText className="mr-2" />
            Pregnancy Probability Assessment Report
          </h2>
          <div className="bg-blue-50 border-l-4 border-blue-400 p-4 mb-4">
            <div className="flex">
              <AlertCircle className="text-blue-400 mr-2 flex-shrink-0 mt-1" size={20} />
              <p className="text-sm text-blue-800">
                <strong>Important Medical Disclaimer:</strong> This assessment is for educational purposes only and cannot replace a medical pregnancy test or professional consultation. Only a pregnancy test and healthcare provider can definitively determine pregnancy.
              </p>
            </div>
          </div>
        </div>

        <div className="mb-6 p-6 bg-gray-50 rounded-lg">
          <h3 className="text-lg font-semibold mb-3">Estimated Probability</h3>
          <div className="flex items-center justify-center mb-4">
            <div className={`text-5xl font-bold ${getProbabilityColor(probability)}`}>
              {probability}%
            </div>
          </div>
          <p className={`text-center text-lg ${getProbabilityColor(probability)}`}>
            {getProbabilityDescription(probability)}
          </p>
        </div>

        <div className="mb-6">
          <h3 className="text-lg font-semibold mb-3">Contributing Factors</h3>
          
          {factors.increase?.length > 0 && (
            <div className="mb-4">
              <h4 className="font-medium text-red-600 mb-2">Factors Increasing Probability:</h4>
              <ul className="list-disc list-inside space-y-1">
                {factors.increase.map((factor, idx) => (
                  <li key={idx} className="text-gray-700">{factor}</li>
                ))}
              </ul>
            </div>
          )}

          {factors.decrease?.length > 0 && (
            <div className="mb-4">
              <h4 className="font-medium text-green-600 mb-2">Factors Decreasing Probability:</h4>
              <ul className="list-disc list-inside space-y-1">
                {factors.decrease.map((factor, idx) => (
                  <li key={idx} className="text-gray-700">{factor}</li>
                ))}
              </ul>
            </div>
          )}

          {factors.neutral?.length > 0 && (
            <div className="mb-4">
              <h4 className="font-medium text-gray-600 mb-2">Other Relevant Factors:</h4>
              <ul className="list-disc list-inside space-y-1">
                {factors.neutral.map((factor, idx) => (
                  <li key={idx} className="text-gray-700">{factor}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="mb-6 p-4 bg-purple-50 rounded-lg">
          <h3 className="text-lg font-semibold mb-3">Recommended Next Steps</h3>
          <ol className="list-decimal list-inside space-y-2">
            {probability > 0 && (
              <>
                <li>
                  <strong>Take a home pregnancy test:</strong> For most accurate results, wait until at least the first day of your missed period. First-morning urine provides the most reliable results.
                </li>
                <li>
                  <strong>Repeat testing if negative but symptoms persist:</strong> HCG levels double every 48-72 hours in early pregnancy, so retesting after a few days may be necessary.
                </li>
                <li>
                  <strong>Schedule a healthcare appointment:</strong> Regardless of test results, if you have concerns or unusual symptoms, consult with a healthcare provider.
                </li>
                {probability > 60 && (
                  <li>
                    <strong>Begin prenatal care if pregnant:</strong> Early prenatal care is important. Start taking prenatal vitamins with folic acid if you haven't already.
                  </li>
                )}
                {answers.stressFactors?.length > 0 && (
                  <li>
                    <strong>Consider other factors:</strong> Stress, weight changes, and other factors you mentioned can affect your menstrual cycle. Discuss these with your healthcare provider.
                  </li>
                )}
              </>
            )}
          </ol>
        </div>

        <div className="mb-6 p-4 bg-yellow-50 rounded-lg">
          <h3 className="text-lg font-semibold mb-3">When to Seek Immediate Medical Care</h3>
          <p className="text-gray-700 mb-2">Contact a healthcare provider immediately if you experience:</p>
          <ul className="list-disc list-inside space-y-1 text-gray-700">
            <li>Severe abdominal pain or cramping</li>
            <li>Heavy vaginal bleeding</li>
            <li>Dizziness or fainting</li>
            <li>Shoulder pain with abdominal pain</li>
            <li>Fever with pelvic pain</li>
          </ul>
        </div>

        <div className="flex justify-center mt-6">
          <button
            onClick={() => {
              setShowReport(false);
              setCurrentQuestion(0);
              setAnswers({});
            }}
            className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            Start New Assessment
          </button>
        </div>
      </div>
    );
  }

  const currentQ = questions[currentQuestion];
  const progress = ((currentQuestion + 1) / questions.length) * 100;

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <div className="mb-6">
        <h2 className="text-2xl font-bold mb-4 flex items-center">
          <Heart className="mr-2 text-pink-500" />
          Pregnancy Probability Assessment
        </h2>
        <div className="w-full bg-gray-200 rounded-full h-2.5">
          <div 
            className="bg-blue-500 h-2.5 rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        <p className="text-sm text-gray-600 mt-2">
          Question {currentQuestion + 1} of {questions.length}
        </p>
      </div>

      <div className="mb-8">
        <h3 className="text-lg font-semibold mb-4">{currentQ.question}</h3>
        
        {currentQ.type === 'select' && (
          <div className="space-y-2">
            {currentQ.options.map((option, idx) => (
              <button
                key={idx}
                onClick={() => handleAnswer(option)}
                className={`w-full text-left p-3 rounded-lg border transition ${
                  answers[currentQ.id] === option
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-300 hover:border-gray-400'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        )}

        {currentQ.type === 'multiselect' && (
          <div className="space-y-2">
            {currentQ.options.map((option, idx) => {
              const selected = answers[currentQ.id] || [];
              const isSelected = selected.includes(option);
              
              return (
                <button
                  key={idx}
                  onClick={() => {
                    if (isSelected) {
                      handleAnswer(selected.filter(item => item !== option));
                    } else {
                      handleAnswer([...selected, option]);
                    }
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-300 hover:border-gray-400'
                  }`}
                >
                  <span className="flex items-center">
                    <span className={`mr-2 ${isSelected ? 'text-blue-500' : 'text-gray-400'}`}>
                      {isSelected ? '☑' : '☐'}
                    </span>
                    {option}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex justify-between">
        <button
          onClick={prevQuestion}
          disabled={currentQuestion === 0}
          className={`flex items-center px-4 py-2 rounded-lg transition ${
            currentQuestion === 0
              ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
              : 'bg-gray-500 text-white hover:bg-gray-600'
          }`}
        >
          <ChevronLeft className="mr-1" size={20} />
          Previous
        </button>
        
        <button
          onClick={nextQuestion}
          disabled={!answers[currentQ.id] || (currentQ.type === 'multiselect' && (!answers[currentQ.id] || answers[currentQ.id].length === 0))}
          className={`flex items-center px-4 py-2 rounded-lg transition ${
            !answers[currentQ.id] || (currentQ.type === 'multiselect' && (!answers[currentQ.id] || answers[currentQ.id].length === 0))
              ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
              : 'bg-blue-500 text-white hover:bg-blue-600'
          }`}
        >
          {currentQuestion === questions.length - 1 ? 'Get Report' : 'Next'}
          {currentQuestion < questions.length - 1 && <ChevronRight className="ml-1" size={20} />}
        </button>
      </div>
    </div>
  );
};

export default PregnancyAssessment;