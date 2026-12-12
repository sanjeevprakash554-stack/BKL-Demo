/**
 * BKL Association AI Chatbot Widget
 * Professional, fully functional chatbot with real AI integration & offline intelligence
 */

(function() {
  'use strict';

  // Configuration (supports optional window.BKL_API_BASE or relative same-origin in production)
  var apiBase = '';
  try {
    if (typeof window !== 'undefined' && window.BKL_API_BASE) {
      apiBase = String(window.BKL_API_BASE).replace(/\/$/, '');
    } else if (typeof window !== 'undefined' && window.location) {
      if (window.location.protocol === 'file:' || ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && window.location.port !== '5000')) {
        apiBase = 'http://' + (window.location.hostname || 'localhost') + ':5000';
      }
    }
  } catch (e) {}

  const CONFIG = {
    API_URL: apiBase + '/api/chat',
    LEAD_API_URL: apiBase + '/api/save-lead',
    SESSION_KEY: 'bkl_chat_session',
    LEADS_KEY: 'bkl_leads',
    MAX_RETRIES: 2,
    REQUEST_TIMEOUT: 2500,
    TYPING_DELAY: 500
  };

  // Helper to detect current language
  function getCurrentLang() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        var saved = localStorage.getItem('bkl_lang');
        if (saved === 'ta') return 'ta';
      }
    } catch (e) {}
    return document.documentElement.lang === 'ta' ? 'ta' : 'en';
  }

  // Generate or retrieve session ID
  function getSessionId() {
    let sessionId = null;
    try {
      sessionId = sessionStorage.getItem(CONFIG.SESSION_KEY);
      if (!sessionId) {
        sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        sessionStorage.setItem(CONFIG.SESSION_KEY, sessionId);
      }
    } catch (e) {
      sessionId = 'session_' + Date.now();
    }
    return sessionId;
  }

  // EMI Math Helper
  function calculateEMI(principal, annualRate, tenureYears) {
    var P = Math.max(0, Number(principal) || 0);
    var rate = Math.max(0, Number(annualRate) || 0);
    var years = Math.max(1, Number(tenureYears) || 1);
    var n = years * 12;

    if (P <= 0) return { emi: 0, totalPayment: 0, totalInterest: 0 };
    if (rate <= 0) {
      var zeroEmi = Math.round(P / n);
      return { emi: zeroEmi, totalPayment: P, totalInterest: 0 };
    }

    var r = rate / 12 / 100;
    var factor = Math.pow(1 + r, n);
    var emi = Math.round((P * r * factor) / (factor - 1));
    var totalPayment = emi * n;
    var totalInterest = Math.max(0, totalPayment - P);

    return { emi: emi, totalPayment: totalPayment, totalInterest: totalInterest };
  }

  function formatINR(number) {
    var val = Math.round(Number(number) || 0);
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
      }).format(val);
    } catch (e) {
      return '₹ ' + val.toLocaleString('en-IN');
    }
  }

  // Offline Financial Knowledge Base
  function generateOfflineResponse(rawMessage) {
    var msg = (rawMessage || '').toLowerCase();
    var isTa = getCurrentLang() === 'ta' || /[\u0B80-\u0BFF]/.test(rawMessage);

    // 1. EMI Calculation Request
    var isEmi = msg.includes('emi') || msg.includes('calculate') || msg.includes('மாத தவணை') || msg.includes('கணக்கிடு');
    if (isEmi) {
      var croreMatch = msg.match(/(\d+(?:\.\d+)?)\s*(?:crores?|cr|கோடி)/i);
      var lakhMatch = msg.match(/(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?|l\b|லட்சம்)/i);
      var rateMatch = msg.match(/(\d+(?:\.\d+)?)\s*%/);
      var tenureMatch = msg.match(/(\d+)\s*(?:years?|yrs?|ஆண்டு|வருடம்)/i);

      var amount = 3000000;
      if (croreMatch) {
        amount = parseFloat(croreMatch[1]) * 10000000;
      } else if (lakhMatch) {
        amount = parseFloat(lakhMatch[1]) * 100000;
      }
      var rate = rateMatch ? parseFloat(rateMatch[1]) : 9.0;
      var tenure = tenureMatch ? parseInt(tenureMatch[1], 10) : 20;

      var res = calculateEMI(amount, rate, tenure);

      if (isTa) {
        return `📊 **மாதிரி EMI கணக்கீடு விவரம்:**\n` +
          `• **கடன் தொகை:** ${formatINR(amount)}\n` +
          `• **மாதிரி வட்டி விகிதம்:** ${rate}% p.a.\n` +
          `• **தவணைக்காலம்:** ${tenure} ஆண்டுகள் (${tenure * 12} மாதங்கள்)\n\n` +
          `💰 **மாதாந்திர EMI: ${formatINR(res.emi)}**\n` +
          `• மொத்த வட்டி: ${formatINR(res.totalInterest)}\n` +
          `• மொத்த திருப்பிச் செலுத்தும் தொகை: ${formatINR(res.totalPayment)}\n\n` +
          `*குறிப்பு: இது மாதிரி மதிப்பீடு மட்டுமே. இறுதி ஒப்புதல் மற்றும் வட்டி வங்கிகளின் விதிமுறைகளுக்கு உட்பட்டது.*\n` +
          `விரிவான கணிப்புகளுக்கு எங்கள் [கடன் கால்குலேட்டரை](index.html#calculator) பயன்படுத்தவும் அல்லது **8072294235** என்ற எண்ணை அழைக்கவும்.`;
      }

      return `📊 **Indicative EMI Calculation:**\n` +
        `• **Loan Amount:** ${formatINR(amount)}\n` +
        `• **Illustrative Rate:** ${rate}% p.a.\n` +
        `• **Tenure:** ${tenure} Years (${tenure * 12} months)\n\n` +
        `💰 **Estimated Monthly EMI: ${formatINR(res.emi)}**\n` +
        `• Total Interest: ${formatINR(res.totalInterest)}\n` +
        `• Total Repayment: ${formatINR(res.totalPayment)}\n\n` +
        `*Note: Mathematical estimate only. Actual interest rates and sanctions depend strictly on lender policy.*\n` +
        `Explore all calculators in our [Calculator Suite](index.html#calculator) or call **8072294235**.`;
    }

    // 2. All 7 Products Overview
    if (msg.includes('product') || msg.includes('all loan') || msg.includes('what do you offer') || msg.includes('what loans') || msg.includes('services') || msg.includes('கடன் வகைகள்') || msg.includes('சேவைகள்')) {
      if (isTa) {
        return `🏦 **பிகேஎல் அசோசியேஷன் – 7 நிதி தயாரிப்புகள்:**\n\n` +
          `1. **வீட்டுக் கடன் (Home Loan):** ₹5 லட்சம் – ₹5 கோடி\n` +
          `2. **சொத்து மீதான கடன் (LAP):** ₹5 லட்சம் – ₹1.25 கோடி\n` +
          `3. **தனிநபர் கடன் (Personal Loan):** ₹5 லட்சம் – ₹25 லட்சம்\n` +
          `4. **வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர்:** ஏற்கனவே உள்ள வீட்டுக் கடனை மாற்றும் வசதி\n` +
          `5. **LAP பேலன்ஸ் டிரான்ஸ்ஃபர்:** சொத்துக் கடனை மறுசீரமைப்பு செய்யும் வசதி\n` +
          `6. **வணிக சொத்து கொள்முதல் கடன்:** சொத்து மதிப்பு மற்றும் தகுதிக்கு ஏற்ப (நிலையான வரம்பு இல்லை)\n` +
          `7. **வணிக அடமானக் கடன் (Commercial Mortgage):** சொத்து மதிப்பு மற்றும் தகுதிக்கு ஏற்ப (நிலையான வரம்பு இல்லை)\n\n` +
          `அனைத்து விவரங்களுக்கும் [கடன் தயாரிப்புகள்](products.html) பக்கத்தைப் பார்க்கவும் அல்லது [விண்ணப்பிக்கவும்](apply.html).`;
      }
      return `🏦 **BKL Association — 7 Financial Products:**\n\n` +
        `1. **Home Loan:** ₹5 Lakhs – ₹5 Crores ([Details](home-loan.html))\n` +
        `2. **Loan Against Property (LAP):** ₹5 Lakhs – ₹1.25 Crores ([Details](lap.html))\n` +
        `3. **Personal Loan:** ₹5 Lakhs – ₹25 Lakhs ([Details](personal-loan.html))\n` +
        `4. **Home Loan Balance Transfer:** Refinance existing home loan ([Details](home-loan-balance-transfer.html))\n` +
        `5. **LAP Balance Transfer:** Refinance existing LAP ([Details](lap-balance-transfer.html))\n` +
        `6. **Commercial Property Purchase:** Contact for Loan Amount & Eligibility ([Details](commercial-property-purchase.html))\n` +
        `7. **Commercial Mortgage:** Contact for Loan Amount & Eligibility ([Details](commercial-mortgage.html))\n\n` +
        `Browse our [Product Catalogue](products.html) or [Apply Online](apply.html).`;
    }

    // 3. Home Loan Balance Transfer (must match before generic Home Loan)
    if ((msg.includes('balance transfer') || msg.includes('transfer') || msg.includes('refinance') || msg.includes('பேலன்ஸ் டிரான்ஸ்ஃபர்')) && (msg.includes('home') || msg.includes('housing') || msg.includes('வீட்டு') || !msg.includes('lap'))) {
      if (msg.includes('lap') || msg.includes('property') || msg.includes('சொத்து')) {
        if (isTa) {
          return `🔄 **LAP பேலன்ஸ் டிரான்ஸ்ஃபர் (LAP Balance Transfer):**\n\n` +
            `• உங்கள் தற்போதைய சொத்து மீதான கடனை (LAP) மற்றொரு வங்கி/NBFC-க்கு மாற்றுவது குறித்து ஆலோசிக்கலாம்.\n` +
            `• மாதாந்திர EMI மற்றும் தவணைக்கால விருப்பங்களை ஒப்பிட்டுப் பார்க்க உதவுகிறோம்.\n` +
            `• *குறிப்பு: வட்டி சேமிப்பு அல்லது கடன் ஒப்புதலுக்கு உத்தரவாதம் அளிக்கப்படுவதில்லை; இது சொத்து மதிப்பு மற்றும் தகுதியைச் சார்ந்தது.*\n\n` +
            `[LAP Balance Transfer பக்கம்](lap-balance-transfer.html) | [விண்ணப்பிக்க](apply.html?product=LAP%20Balance%20Transfer)`;
        }
        return `🔄 **LAP Balance Transfer:**\n\n` +
          `• Explore transferring your existing Loan Against Property to another lender to compare EMI and repayment options.\n` +
          `• No fixed loan amount published — assessed on existing balance, property valuation, and lender eligibility.\n` +
          `• Use our indicative comparison calculator without any guaranteed interest savings.\n\n` +
          `View [LAP Balance Transfer](lap-balance-transfer.html) or [Apply Now](apply.html?product=LAP%20Balance%20Transfer).`;
      }
      if (isTa) {
        return `🔄 **வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர் (Home Loan Balance Transfer):**\n\n` +
          `• உங்கள் தற்போதைய வீட்டுக் கடனை வேறொரு வங்கி/NBFC-க்கு மாற்றுவதன் மூலம் சாத்தியமான EMI மாற்றங்கள் மற்றும் தவணைக்கால விருப்பங்களை ஆராயலாம்.\n` +
          `• *குறிப்பு: வட்டி சேமிப்பு அல்லது கடன் ஒப்புதல் வங்கியின் விதிமுறைகளுக்கு உட்பட்டது; உத்தரவாதம் இல்லை.*\n\n` +
          `[Home Loan Balance Transfer பக்கம்](home-loan-balance-transfer.html) | [விண்ணப்பிக்க](apply.html?product=Home%20Loan%20Balance%20Transfer)`;
      }
      return `🔄 **Home Loan Balance Transfer:**\n\n` +
        `• Enquire about transferring your existing Home Loan to another lender to review indicative EMI differences and revised tenures.\n` +
        `• Includes an indicative comparison calculator with break-even estimation.\n` +
        `• Interest savings and approval depend strictly on lender assessment and are never guaranteed.\n\n` +
        `View [Home Loan Balance Transfer](home-loan-balance-transfer.html) or [Apply Now](apply.html?product=Home%20Loan%20Balance%20Transfer).`;
    }

    // 4. LAP Balance Transfer (explicit LAP BT query)
    if ((msg.includes('lap balance') || msg.includes('lap bt') || msg.includes('lap transfer')) || (msg.includes('lap') && msg.includes('transfer'))) {
      if (isTa) {
        return `🔄 **LAP பேலன்ஸ் டிரான்ஸ்ஃபர்:**\n\n` +
          `• ஏற்கனவே உள்ள சொத்துக் கடனை மாற்றுவதற்கான தகுதி, சொத்து மதிப்பீடு மற்றும் EMI ஒப்பீட்டைப் பெறலாம்.\n` +
          `• [விவரங்கள் பார்க்க](lap-balance-transfer.html) அல்லது அழைக்கவும்: **8072294235**.`;
      }
      return `🔄 **LAP Balance Transfer:**\n\n` +
        `• Refinance options for existing Loans Against Property based on property valuation and lender eligibility.\n` +
        `• Try the indicative calculator on [LAP Balance Transfer](lap-balance-transfer.html) or [Apply Online](apply.html?product=LAP%20Balance%20Transfer).`;
    }

    // 5. Commercial Property Purchase (NO fixed amount rule!)
    if (msg.includes('commercial property purchase') || msg.includes('commercial purchase') || msg.includes('buy commercial') || msg.includes('shop loan') || msg.includes('office purchase') || msg.includes('வணிக சொத்து கொள்முதல்')) {
      if (isTa) {
        return `🏢 **வணிக சொத்து கொள்முதல் கடன் (Commercial Property Purchase):**\n\n` +
          `• வணிக கடைகள், அலுவலக இடங்கள் மற்றும் வணிக கட்டிடங்கள் வாங்குவதற்கான நிதி வழிகாட்டுதல்.\n` +
          `• *கடன் தொகை:* சொத்து மதிப்பு மற்றும் விண்ணப்பதாரரின் தகுதியைச் சார்ந்தது — நிலையான குறைந்தபட்ச/அதிகபட்ச வரம்பு நிர்ணயிக்கப்படவில்லை.\n\n` +
          `[விவரங்கள் பார்க்க](commercial-property-purchase.html) | [விண்ணப்பிக்க](apply.html?product=Commercial%20Property%20Purchase)`;
      }
      return `🏢 **Commercial Property Purchase:**\n\n` +
        `• Looking to purchase a commercial property? BKL Association can help you explore suitable financing options based on property value, applicant eligibility and lender requirements.\n` +
        `• Eligible properties: Commercial shops, office spaces, business buildings, and commercial units.\n` +
        `• **Loan Amount:** No fixed minimum or maximum published — loan amount is subject to property valuation and lender eligibility.\n\n` +
        `View [Commercial Property Purchase](commercial-property-purchase.html) or [Contact Us for Details](apply.html?product=Commercial%20Property%20Purchase).`;
    }

    // 6. Commercial Mortgage (NO fixed amount rule!)
    if (msg.includes('commercial mortgage') || (msg.includes('commercial') && msg.includes('mortgage')) || msg.includes('வணிக அடமானம்') || msg.includes('வணிக சொத்து')) {
      if (isTa) {
        return `🏛️ **வணிக அடமானக் கடன் (Commercial Mortgage):**\n\n` +
          `• உங்கள் சொந்த வணிக சொத்தின் மீது அடமான நிதி விருப்பங்களை ஆராயுங்கள்.\n` +
          `• *கடன் தொகை:* சொத்து மதிப்பீடு, வங்கி கொள்கை மற்றும் தகுதியைச் சார்ந்தது (நிலையான வரம்பு இல்லை).\n\n` +
          `[விவரங்கள் பார்க்க](commercial-mortgage.html) | [விண்ணப்பிக்க](apply.html?product=Commercial%20Mortgage)`;
      }
      return `🏛️ **Commercial Mortgage:**\n\n` +
        `• Unlock the financial potential of your commercial property with mortgage financing options subject to property valuation and lender eligibility.\n` +
        `• **Loan Amount:** No fixed minimum or maximum published — loan amount is subject to property valuation, lender policy and applicant eligibility.\n\n` +
        `View [Commercial Mortgage](commercial-mortgage.html) or [Enquire Online](apply.html?product=Commercial%20Mortgage).`;
    }

    // 7. Personal Loan (₹5 Lakhs – ₹25 Lakhs)
    if (msg.includes('personal loan') || msg.includes('personal') || msg.includes('தனிநபர் கடன்')) {
      if (isTa) {
        return `💼 **தனிநபர் கடன் (Personal Loan):**\n\n` +
          `• **உறுதிசெய்யப்பட்ட கடன் வரம்பு:** ₹5 லட்சம் முதல் ₹25 லட்சம் வரை\n` +
          `• **தகுதியானவர்கள்:** மாத சம்பளம் பெறுவோர், சுயதொழில் நிபுணர்கள் மற்றும் வணிக உரிமையாளர்கள்\n` +
          `• சொத்து அடமானம் இல்லாமல் வருமானம் மற்றும் கிரெடிட் தகுதியின் அடிப்படையில்.\n\n` +
          `[Personal Loan பக்கம்](personal-loan.html) | [விண்ணப்பிக்க](apply.html?product=Personal%20Loan)`;
      }
      return `💼 **Personal Loan Solutions:**\n\n` +
        `• **Confirmed Loan Range:** ₹5 Lakhs – ₹25 Lakhs\n` +
        `• **Target Customers:** Salaried Employees, Self-Employed Professionals & Business Owners\n` +
        `• Collateral-free options evaluated on verifiable income and lender guidelines (no guaranteed approval or pre-promised rates).\n\n` +
        `Visit [Personal Loan](personal-loan.html), estimate EMIs on our [Calculator](index.html?tool=personal#calculator), or [Apply Now](apply.html?product=Personal%20Loan).`;
    }

    // 8. How to apply queries
    if (msg.includes('how to apply') || msg.includes('how can i apply') || msg.includes('apply') || msg.includes('விண்ணப்பி')) {
      if (isTa) {
        return `📝 **பிகேஎல் அசோசியேஷனில் எவ்வாறு விண்ணப்பிப்பது?**\n\n` +
          `1. எங்கள் [ஆன்லைன் விண்ணப்பப் படிவம்](apply.html) மூலம் 7 கடன்களில் ஒன்றைத் தேர்ந்தெடுக்கவும்.\n` +
          `2. உங்கள் விவரங்களைச் சமர்ப்பித்து தனித்துவமான Enquiry Reference ID-ஐப் பெறவும்.\n` +
          `3. அல்லது நேரடியாக **8072294235** என்ற எண்ணில் அழைக்கவும் / [WhatsApp](https://wa.me/918072294235) செய்யவும்.`;
      }
      return `📝 **How to Apply with BKL Association:**\n\n` +
        `1. Open our [Online Eligibility & Application Wizard](apply.html) and choose from all 7 loan products.\n` +
        `2. Fill in your details to receive an instant Enquiry Reference ID.\n` +
        `3. Alternatively, submit an enquiry directly on any product page, or call **8072294235** / email **teambklassociation0003@gmail.com**.`;
    }

    // 9. Home Loan queries (₹5L – ₹5Cr)
    if (msg.includes('home loan') || msg.includes('house loan') || msg.includes('housing') || msg.includes('வீட்டு') || msg.includes('கடன்')) {
      if (isTa) {
        return `🏡 **பிகேஎல் அசோசியேஷன் வீட்டுக் கடன் (Home Loan):**\n\n` +
          `• **கடன் வரம்பு:** ₹5 லட்சம் முதல் ₹5 கோடி வரை\n` +
          `• **யாருக்கு:** மாத சம்பளம் பெறுவோர் மற்றும் சுயதொழில் செய்வோர்\n` +
          `• **சிறப்பு விருப்பங்கள்:** தகுதிக்குட்பட்ட விண்ணப்பதாரர்களுக்கு ITR & GST இன்றி மற்றும் அப்ரூவ்டு பிளான் (Building Plan) தேவையில்லாத விருப்பங்கள் (வங்கி விதிமுறைகளுக்கு உட்பட்டது)*\n\n` +
          `உங்கள் தகுதியை அறிய **8072294235** என்ற எண்ணை அழைக்கவும் அல்லது [தகுதி சரிபார்க்கவும்](apply.html?product=Home%20Loan).`;
      }
      return `🏡 **BKL Association Home Loan Solutions:**\n\n` +
        `• **Confirmed Financing Range:** ₹5 Lakhs – ₹5 Crores\n` +
        `• **Applicant Profiles:** Salaried and Self-Employed applicants\n` +
        `• **Special Options:** Pathways for eligible applicants without ITR & GST, and building-plan-not-required options where applicable (subject to lender assessment, not guaranteed)*.\n\n` +
        `View [Home Loan](home-loan.html), [Apply Online](apply.html?product=Home%20Loan), or call **8072294235**.`;
    }

    // 10. LAP (Loan Against Property) (₹5L – ₹1.25Cr)
    if (msg.includes('lap') || msg.includes('against property') || msg.includes('mortgage') || msg.includes('சொத்து')) {
      if (isTa) {
        return `🏢 **சொத்து மீதான கடன் (Loan Against Property - LAP):**\n\n` +
          `• **கடன் வரம்பு:** ₹5 லட்சம் முதல் ₹1.25 கோடி வரை\n` +
          `• **சொத்து வகைகள்:** குடியிருப்பு மற்றும் வணிக சொத்துக்கள்\n` +
          `• **யாருக்கு:** சம்பளம் பெறுவோர் & சுயதொழில் செய்வோர்\n` +
          `• *குறிப்பு: சொத்து அடமானம் என்பதால் திருப்பிச் செலுத்தும் பொறுப்பு முக்கியம். இறுதி அனுமதி வங்கி மதிப்பீட்டைச் சார்ந்தது.*\n\n` +
          `[LAP விவரங்கள்](lap.html) | அழைக்கவும்: **8072294235**.`;
      }
      return `🏢 **Loan Against Property (LAP) Guidance:**\n\n` +
        `• **Confirmed Borrowing Range:** ₹5 Lakhs – ₹1.25 Crores\n` +
        `• **Eligible Collateral:** Residential and commercial properties across Tamil Nadu\n` +
        `• **Applicants:** Salaried & Self-Employed (property valuation and clear title assessment apply)\n` +
        `• *Disclosure: Mortgaging property carries repayment risk in case of default.*\n\n` +
        `Explore [Loan Against Property](lap.html) or call **8072294235**.`;
    }

    // 4. Document requirements
    if (msg.includes('document') || msg.includes('proof') || msg.includes('paper') || msg.includes('ஆவணம்') || msg.includes('தேவை') || msg.includes('plan')) {
      if (isTa) {
        return `📋 **தேவையான முக்கிய ஆவணங்கள்:**\n\n` +
          `**மாத சம்பளம் பெறுவோர்:**\n` +
          `• பான் கார்டு & ஆதார் கார்டு (KYC)\n` +
          `• கடந்த 3-6 மாத சம்பள சீட்டுகள் (Salary Slips)\n` +
          `• கடந்த 6 மாத வங்கி கணக்கு அறிக்கை (Bank Statement)\n\n` +
          `**தொழில் செய்வோர் / சுயதொழில்:**\n` +
          `• பான் & ஆதார்\n` +
          `• வணிக சான்று & வங்கி கணக்கு அறிக்கை (6-12 மாதங்கள்)\n` +
          `• ITR / GST ஆவணங்கள் (ITR இல்லாதவர்களுக்கும் கடன் பெரும் வாய்ப்பு உண்டு*)\n\n` +
          `**சொத்து ஆவணங்கள்:**\n` +
          `• சொத்து மூலப்பத்திரம் & பட்டா நகல் (வீட்டுக் கடனுக்கு அப்ரூவ்டு பிளான் தேவையில்லை*).\n\n` +
          `மேலும் விவரங்களுக்கு அழைக்கவும்: **8072294235**.`;
      }
      return `📋 **Standard Documentation Checklist:**\n\n` +
        `**For Salaried Applicants:**\n` +
        `• KYC: PAN Card & Aadhaar Card\n` +
        `• Income: Last 3–6 months payslips & Form 16\n` +
        `• Banking: Last 6 months salary account bank statements\n\n` +
        `**For Self-Employed / Business:**\n` +
        `• KYC & Business Registration proof\n` +
        `• Last 12 months primary banking statements\n` +
        `• Options available without mandatory ITR & GST*\n\n` +
        `**Property Documents:**\n` +
        `• Property title deed, parent documents, and Patta (Approved building plan NOT required for eligible home loans*).\n\n` +
        `Call **8072294235** for guidance on your specific profile.`;
    }

    // Terms & Conditions queries
    if (msg.includes('term') || msg.includes('condition') || msg.includes('policy') || msg.includes('legal') || msg.includes('விதிமுறை')) {
      if (isTa) {
        return `📜 **விதிமுறைகள் மற்றும் நிபந்தனைகள் (Terms & Conditions):**\n\n` +
          `• பிகேஎல் அசோசியேஷன் ஒரு கடன் ஆலோசனை மற்றும் வழிகாட்டுதல் நிறுவனம். நாங்கள் வங்கிகள் மற்றும் நிதி நிறுவனங்களுடன் உங்களை இணைக்கிறோம்.\n` +
          `• கடன் ஒப்புதல், வட்டி விகிதம் மற்றும் தவணைகள் வங்கியின் தணிக்கைக்கு உட்பட்டது.\n` +
          `• வீட்டுக் கடன்: ₹5 லட்சம் முதல் ₹5 கோடி வரை (அப்ரூவ்டு பிளான் தேவையில்லை*).\n` +
          `• சொத்துக் கடன்: ₹5 லட்சம் முதல் ₹1.25 கோடி வரை (ITR/GST இன்றியும் பெறலாம்*).\n\n` +
          `முழுமையான விவரங்களுக்கு எங்கள் [விதிமுறைகள் பக்கத்தை (Terms)](terms.html) பார்க்கவும் அல்லது அழைக்கவும்: **8072294235**.`;
      }
      return `📜 **BKL Association Terms & Conditions Summary:**\n\n` +
        `• BKL Association functions as an independent loan facilitator and advisory service connecting borrowers to banks/HFCs across Tamil Nadu.\n` +
        `• All credit decisions, sanction terms, interest rates, and disbursements are decided exclusively by the participating lending institutions.\n` +
        `• Home Loans (₹5L to ₹5Cr) with Building Plan Not Required* for eligible properties.\n` +
        `• Loan Against Property (₹5L to ₹1.25Cr) with options without ITR & GST*.\n\n` +
        `Read our full [Terms and Conditions](terms.html) or speak with our team directly at **8072294235**.`;
    }

    // 5. Eligibility conditions
    if (msg.includes('eligib') || msg.includes('cibil') || msg.includes('criteria') || msg.includes('salary') || msg.includes('தகுதி')) {
      if (isTa) {
        return `✅ **கடன் தகுதி அளவுகோல்கள்:**\n\n` +
          `• **வயது வரம்பு:** 21 முதல் 65 வயது வரை\n` +
          `• **சிபில் ஸ்கோர் (CIBIL):** 650+ பரிந்துரைக்கப்படுகிறது\n` +
          `• **வருமான வரம்பு:** மாதாந்திர திருப்பி செலுத்தும் திறன் 40%-50% FOIR வரம்பிற்குள் இருக்க வேண்டும்\n` +
          `• **இடம்:** தமிழ்நாடு முழுவதும் உள்ள சொத்துக்கள்\n` +
          `• **சிறப்பம்சம்:** முறையான ITR இல்லாத சுயதொழில் செய்வோருக்கும் வழிகாட்டுகிறோம்.\n\n` +
          `உங்கள் தகுதியை உடனடியாக மதிப்பிட அழைக்கவும்: **8072294235**.`;
      }
      return `✅ **Key Borrowing Eligibility Factors:**\n\n` +
        `• **Age Criteria:** 21 to 65 years (at loan maturity)\n` +
        `• **Credit Rating:** CIBIL score of 650+ preferred for fast sanction\n` +
        `• **Repayment Capacity:** Total EMI obligations within 40%–50% of monthly net income\n` +
        `• **Geography:** Properties located across Tamil Nadu\n` +
        `• **Flexibility:** Alternative verification options without formal ITR & GST for eligible applicants*.\n\n` +
        `Test your parameters with our [Online Eligibility Wizard](apply.html) or call **8072294235**.`;
    }

    // 6. Contact / Helpline / Location
    if (msg.includes('contact') || msg.includes('phone') || msg.includes('call') || msg.includes('number') || msg.includes('address') || msg.includes('location') || msg.includes('office') || msg.includes('email') || msg.includes('mail') || msg.includes('தொடர்பு')) {
      if (isTa) {
        return `📞 **பிகேஎல் அசோசியேஷன் நேரடி தொடர்பு:**\n\n` +
          `• **தொலைபேசி எண்:** [8072294235](tel:8072294235)\n` +
          `• **மின்னஞ்சல்:** [teambklassociation0003@gmail.com](mailto:teambklassociation0003@gmail.com)\n` +
          `• **சேவை நேரம்:** திங்கள் முதல் சனி வரை | காலை 9:30 முதல் மாலை 6:30 வரை\n` +
          `• **சேவை பகுதி:** தமிழ்நாடு முழுவதும்\n\n` +
          `கீழே உள்ள 'Talk to Expert' பொத்தானை கிளிக் செய்து உங்கள் விவரங்களை அனுப்பினால் எங்கள் ஆலோசகர் உங்களை அழைப்பார்.`;
      }
      return `📞 **BKL Association Direct Advisory Helpline:**\n\n` +
        `• **Direct Phone:** [8072294235](tel:8072294235)\n` +
        `• **Email:** [teambklassociation0003@gmail.com](mailto:teambklassociation0003@gmail.com)\n` +
        `• **Business Hours:** Monday to Saturday | 9:30 AM to 6:30 PM (IST)\n` +
        `• **Coverage Area:** Serving clients across Tamil Nadu\n\n` +
        `Click the **Talk to Expert** button below or call us directly right now!`;
    }

    // 7. General Greetings
    if (isTa) {
      return `வணக்கம்! 🙏 பிகேஎல் அசோசியேஷன் கடன் ஆலோசனைக்கு வரவேற்கிறோம்.\n\n` +
        `நாங்கள் 7 நிதித் தயாரிப்புகளில் ஆலோசனை வழங்குகிறோம்:\n` +
        `• **வீட்டுக் கடன்** (₹5L – ₹5 கோடி)\n` +
        `• **சொத்து மீதான கடன் (LAP)** (₹5L – ₹1.25 கோடி)\n` +
        `• **தனிநபர் கடன் (Personal Loan)** (₹5L – ₹25L)\n` +
        `• **வீட்டுக் கடன் & LAP பேலன்ஸ் டிரான்ஸ்ஃபர்**\n` +
        `• **வணிக சொத்து கொள்முதல் & வணிக அடமானம்**\n\n` +
        `கீழே உள்ள தலைப்பைத் தேர்ந்தெடுக்கவும் அல்லது **8072294235** என்ற எண்ணை அழைக்கவும்.`;
    }

    return `Hello! 👋 Welcome to BKL Association Loan Advisory.\n\n` +
      `We assist across **7 Financial Products**:\n` +
      `• **Home Loan** (₹5 Lakhs – ₹5 Crores)\n` +
      `• **Loan Against Property (LAP)** (₹5 Lakhs – ₹1.25 Crores)\n` +
      `• **Personal Loan** (₹5 Lakhs – ₹25 Lakhs)\n` +
      `• **Home Loan & LAP Balance Transfer**\n` +
      `• **Commercial Property Purchase & Commercial Mortgage**\n\n` +
      `Choose a quick option below or ask your question. Call **8072294235** for direct guidance.`;
  }

  // Initialize chatbot
  function initChatbot() {
    if (document.getElementById('chatWidget')) return;

    var isTa = getCurrentLang() === 'ta';

    var chatHTML = `
      <div class="chat-widget" id="chatWidget">
        <!-- Chat Toggle Button -->
        <button class="chat-toggle-btn" id="chatToggleBtn" aria-label="Open chat" type="button">
          <svg class="chat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          </svg>
          <svg class="close-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>

        <!-- Chat Window -->
        <div class="chat-window" id="chatWindow" role="dialog" aria-modal="true" aria-label="BKL Loan Advisor Chat">
          <!-- Header -->
          <div class="chat-header">
            <div class="chat-header-info">
              <div class="chat-avatar">BKL</div>
              <div>
                <h3 class="chat-title">BKL Loan Advisor</h3>
                <div class="chat-status">
                  <span class="status-dot"></span>
                  <span>Active &bull; Advisory Support</span>
                </div>
              </div>
            </div>
            <div class="chat-actions">
              <button class="chat-action-btn" id="minimizeBtn" aria-label="Close chat" type="button">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
          </div>

          <!-- Messages Area -->
          <div class="chat-messages" id="chatMessages" tabindex="0">
            <div class="welcome-message">
              <div class="welcome-message-icon">👋</div>
              <h3>${isTa ? 'பிகேஎல் அசோசியேஷன்' : 'Welcome to BKL Association!'}</h3>
              <p>${isTa ? 'வீட்டுக் கடன், LAP, தனிநபர் கடன், பேலன்ஸ் டிரான்ஸ்ஃபர் மற்றும் வணிக நிதி குறித்து எவ்வாறு உதவ முடியும்?' : 'How can we assist with Home Loans, LAP, Personal Loans, Balance Transfers, or Commercial Finance today?'}</p>
            </div>
          </div>

          <!-- Quick Replies -->
          <div class="quick-replies" id="quickReplies">
            <button class="quick-reply-btn" type="button" data-message="${isTa ? 'பிகேஎல் வழங்கும் 7 கடன் வகைகள் என்ன?' : 'What products does BKL offer?'}">${isTa ? '7 கடன் வகைகள்' : 'All 7 Products'}</button>
            <button class="quick-reply-btn" type="button" data-message="${isTa ? 'வீட்டுக் கடன் விவரம்' : 'Tell me about Home Loan'}">${isTa ? 'வீட்டுக் கடன்' : 'Home Loan'}</button>
            <button class="quick-reply-btn" type="button" data-message="${isTa ? 'தனிநபர் கடன் வரம்பு என்ன?' : 'What is the Personal Loan limit?'}">${isTa ? 'தனிநபர் கடன்' : 'Personal Loan'}</button>
            <button class="quick-reply-btn" type="button" data-message="${isTa ? 'பேலன்ஸ் டிரான்ஸ்ஃபர் பற்றி கூறவும்' : 'What is Home Loan Balance Transfer?'}">${isTa ? 'பேலன்ஸ் டிரான்ஸ்ஃபர்' : 'Balance Transfer'}</button>
            <button class="quick-reply-btn" type="button" data-message="${isTa ? 'வணிக அடமானக் கடன் பற்றி கூறவும்' : 'What is Commercial Mortgage?'}">${isTa ? 'வணிக நிதி' : 'Commercial'}</button>
            <button class="quick-reply-btn" type="button" data-message="${isTa ? 'தேவையான ஆவணங்கள் என்ன?' : 'What documents are required?'}">${isTa ? 'ஆவணங்கள்' : 'Documents'}</button>
            <button class="quick-reply-btn" type="button" data-message="${isTa ? 'ஆலோசகருடன் பேச வேண்டும்' : 'I want to talk to an expert'}">${isTa ? 'ஆலோசகர் அழைப்பு' : 'Talk to Expert'}</button>
          </div>

          <!-- Error Message Bar -->
          <div class="error-message" id="errorMessage"></div>

          <!-- Input Area -->
          <div class="chat-input-area">
            <textarea 
              class="chat-input" 
              id="chatInput" 
              placeholder="${isTa ? 'உங்கள் கேள்வியை தட்டச்சு செய்யவும்...' : 'Type your loan query here...'}"
              rows="1"
              maxlength="500"
              aria-label="Chat message"
            ></textarea>
            <button class="chat-send-btn" id="sendBtn" aria-label="Send message" type="button">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', chatHTML);

    var toggleBtn = document.getElementById('chatToggleBtn');
    var chatWindow = document.getElementById('chatWindow');
    var minimizeBtn = document.getElementById('minimizeBtn');
    var chatMessages = document.getElementById('chatMessages');
    var chatInput = document.getElementById('chatInput');
    var sendBtn = document.getElementById('sendBtn');
    var quickReplies = document.getElementById('quickReplies');
    var errorMessage = document.getElementById('errorMessage');

    var isSending = false;

    // Event Listeners
    if (toggleBtn) toggleBtn.addEventListener('click', toggleChat);
    if (minimizeBtn) minimizeBtn.addEventListener('click', toggleChat);
    if (sendBtn) sendBtn.addEventListener('click', sendMessage);
    if (chatInput) {
      chatInput.addEventListener('keydown', handleKeyPress);
      chatInput.addEventListener('input', autoResize);
    }

    if (quickReplies) {
      quickReplies.addEventListener('click', function(e) {
        var btn = e.target.closest('.quick-reply-btn');
        if (btn && btn.dataset.message) {
          chatInput.value = btn.dataset.message;
          sendMessage();
        }
      });
    }

    // Initial greeting
    setTimeout(function() {
      var greeting = getCurrentLang() === 'ta' ?
        'வணக்கம்! 🙏 பிகேஎல் அசோசியேஷன் கடன் ஆலோசனைக்கு வரவேற்கிறோம். உடனடி உதவிக்கு அழைக்கவும்: **8072294235**' :
        'Hi there! Welcome to BKL Association. 👋 How can we help you explore your loan options today? Call us directly at **8072294235**.';
      addBotMessage(greeting);
    }, 400);

    function toggleChat() {
      var isActive = chatWindow.classList.toggle('active');
      toggleBtn.classList.toggle('active');
      toggleBtn.setAttribute('aria-expanded', isActive ? 'true' : 'false');

      if (isActive) {
        setTimeout(function() {
          chatInput.focus();
        }, 150);
        scrollToBottom();
      }
    }

    function handleKeyPress(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    }

    function autoResize() {
      chatInput.style.height = 'auto';
      chatInput.style.height = Math.min(100, chatInput.scrollHeight) + 'px';
    }

    async function sendMessage() {
      if (isSending) return;
      var message = (chatInput.value || '').trim();
      if (!message) return;

      isSending = true;
      chatInput.value = '';
      chatInput.style.height = 'auto';
      sendBtn.disabled = true;
      hideError();

      addUserMessage(message);
      showTyping();

      if (isContactRequest(message)) {
        hideTyping();
        showContactForm();
        isSending = false;
        sendBtn.disabled = false;
        return;
      }

      var botResponse = null;

      // Try Backend API with timeout
      try {
        var controller = new AbortController();
        var timeoutId = setTimeout(function() { controller.abort(); }, CONFIG.REQUEST_TIMEOUT);

        var response = await fetch(CONFIG.API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: message,
            session_id: getSessionId(),
            lang: getCurrentLang()
          }),
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response && response.ok) {
          var data = await response.json();
          if (data && data.response) {
            botResponse = data.response;
          }
        }
      } catch (e) {
        // Fallback to offline knowledge base seamlessly
      }

      // If backend didn't respond, use intelligent offline knowledge base
      if (!botResponse) {
        await new Promise(function(resolve) { setTimeout(resolve, CONFIG.TYPING_DELAY); });
        botResponse = generateOfflineResponse(message);
      }

      hideTyping();
      addBotMessage(botResponse);

      isSending = false;
      sendBtn.disabled = false;
      chatInput.focus();
    }

    function addUserMessage(text) {
      var time = formatTime(new Date());
      var messageHTML = `
        <div class="message user">
          <div class="message-avatar">You</div>
          <div class="message-content">
            <div class="message-bubble">${escapeHtml(text)}</div>
            <div class="message-time">${time}</div>
          </div>
        </div>
      `;
      chatMessages.insertAdjacentHTML('beforeend', messageHTML);
      scrollToBottom();
    }

    function addBotMessage(text) {
      var time = formatTime(new Date());
      var formattedText = formatBotMessage(text);
      var messageHTML = `
        <div class="message bot">
          <div class="message-avatar">BKL</div>
          <div class="message-content">
            <div class="message-bubble">${formattedText}</div>
            <div class="message-time">${time}</div>
          </div>
        </div>
      `;
      chatMessages.insertAdjacentHTML('beforeend', messageHTML);
      scrollToBottom();
    }

    function showTyping() {
      hideTyping();
      var typingHTML = `
        <div class="message bot" data-typing-msg="true">
          <div class="message-avatar">BKL</div>
          <div class="typing-indicator active">
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
          </div>
        </div>
      `;
      chatMessages.insertAdjacentHTML('beforeend', typingHTML);
      scrollToBottom();
    }

    function hideTyping() {
      document.querySelectorAll('[data-typing-msg="true"]').forEach(function(el) {
        el.remove();
      });
    }

    function showContactForm() {
      var isTa = getCurrentLang() === 'ta';
      var formHTML = `
        <div class="message bot">
          <div class="message-avatar">BKL</div>
          <div class="message-content">
            <div class="message-bubble">
              <p style="margin: 0 0 10px;"><strong>${isTa ? 'எங்கள் கடன் ஆலோசனை நிபுணருடன் பேச:' : "I'd be glad to connect you with our loan advisory specialist!"}</strong></p>
              <p style="margin: 0 0 10px; font-size: 13px;">${isTa ? 'உங்கள் தொடர்பு விவரங்களை உள்ளிடவும்:' : 'Please share your details and we will call you back shortly:'}</p>
              <form id="contactForm" style="display: flex; flex-direction: column; gap: 8px;">
                <input type="text" id="leadName" placeholder="${isTa ? 'உங்கள் பெயர் (Full Name)' : 'Your Full Name'}" required 
                  style="padding: 8px 12px; border: 1px solid #CBD5E1; border-radius: 6px; font-size: 13px;">
                <input type="tel" id="leadPhone" placeholder="${isTa ? '10-இலக்க மொபைல் எண்' : '10-Digit Mobile Number'}" required pattern="[6-9][0-9]{9}" inputmode="numeric" maxlength="10"
                  style="padding: 8px 12px; border: 1px solid #CBD5E1; border-radius: 6px; font-size: 13px;">
                <select id="leadLoanType" required
                  style="padding: 8px 12px; border: 1px solid #CBD5E1; border-radius: 6px; font-size: 13px; background: white;">
                  <option value="">${isTa ? 'கடன் வகையை தேர்ந்தெடுக்கவும்' : 'Select Financial Product'}</option>
                  <option value="Home Loan">${isTa ? 'வீட்டுக் கடன் (₹5L – ₹5 கோடி)' : 'Home Loan (₹5L – ₹5Cr)'}</option>
                  <option value="Loan Against Property">${isTa ? 'சொத்து கடன் LAP (₹5L – ₹1.25 கோடி)' : 'Loan Against Property (₹5L – ₹1.25Cr)'}</option>
                  <option value="Personal Loan">${isTa ? 'தனிநபர் கடன் (₹5L – ₹25L)' : 'Personal Loan (₹5L – ₹25L)'}</option>
                  <option value="Home Loan Balance Transfer">${isTa ? 'வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர்' : 'Home Loan Balance Transfer'}</option>
                  <option value="LAP Balance Transfer">${isTa ? 'LAP பேலன்ஸ் டிரான்ஸ்ஃபர்' : 'LAP Balance Transfer'}</option>
                  <option value="Commercial Property Purchase">${isTa ? 'வணிக சொத்து கொள்முதல்' : 'Commercial Property Purchase'}</option>
                  <option value="Commercial Mortgage">${isTa ? 'வணிக அடமானக் கடன்' : 'Commercial Mortgage'}</option>
                </select>
                <button type="submit" class="quick-reply-btn" 
                  style="background: var(--primary-navy); color: white; border: none; padding: 10px; border-radius: 6px; cursor: pointer; font-weight: 700;">
                  ${isTa ? 'விவரங்களை அனுப்பவும்' : 'Request Advisory Callback'}
                </button>
              </form>
              <p style="margin: 8px 0 0; font-size: 11px; color: #64748B;">
                🔒 Confidential inquiry. You can also call us directly at <a href="tel:8072294235" style="color: inherit; font-weight: 700;">8072294235</a>.
              </p>
            </div>
          </div>
        </div>
      `;
      chatMessages.insertAdjacentHTML('beforeend', formHTML);
      scrollToBottom();

      var cForm = document.getElementById('contactForm');
      if (cForm) {
        cForm.addEventListener('submit', async function(e) {
          e.preventDefault();
          var nameInput = document.getElementById('leadName');
          var phoneInput = document.getElementById('leadPhone');
          var loanTypeInput = document.getElementById('leadLoanType');

          var name = nameInput ? nameInput.value.trim() : '';
          var rawPhone = phoneInput ? phoneInput.value.trim() : '';
          var phone = rawPhone.replace(/[\s\-\(\)]/g, '');
          if (phone.indexOf('+91') === 0) phone = phone.substring(3);
          if (phone.indexOf('91') === 0 && phone.length === 12) phone = phone.substring(2);
          if (phone.indexOf('0') === 0 && phone.length === 11) phone = phone.substring(1);
          var loanType = loanTypeInput ? loanTypeInput.value : '';

          if (!name || !phone || !loanType) {
            showError('Please fill all required fields');
            return;
          }

          if (!/^[6-9]\d{9}$/.test(phone)) {
            showError('Please enter a valid 10-digit Indian mobile number');
            return;
          }

          var leadRecord = {
            name: name,
            phone: phone,
            loan_type: loanType,
            session_id: getSessionId(),
            timestamp: new Date().toISOString()
          };

          var submitBtn = cForm.querySelector('[type="submit"]');
          if (submitBtn) submitBtn.disabled = true;

          try {
            var res = await fetch(CONFIG.LEAD_API_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(leadRecord)
            });
            var data = await res.json();
            if (!res.ok || !data || !data.reference_id) {
              throw new Error((data && data.error) || 'Could not save enquiry');
            }

            var successMsg = getCurrentLang() === 'ta' ?
              `✅ நன்றி ${escapeHtml(name)}! உங்கள் **${escapeHtml(loanType)}** விவரங்கள் பதிவு செய்யப்பட்டது (Ref ID: **${escapeHtml(data.reference_id)}**). எங்கள் ஆலோசகர் **${phone}** என்ற எண்ணில் தொடர்புகொள்வார்.` :
              `✅ Thank you ${escapeHtml(name)}! Your **${escapeHtml(loanType)}** callback enquiry is saved (Reference ID: **${escapeHtml(data.reference_id)}**). Our advisor will reach out to **${phone}** shortly, or call **8072294235**.`;

            addBotMessage(successMsg);
            cForm.remove();
          } catch (err) {
            if (submitBtn) submitBtn.disabled = false;
            var failMsg = getCurrentLang() === 'ta' ?
              `⚠️ சேவையகத்தில் பதிவு செய்ய முடியவில்லை. நேரடியாக **8072294235** என்ற எண்ணில் அழைக்கவும் அல்லது [விண்ணப்பப் படிவத்தை](apply.html) பயன்படுத்தவும்.` :
              `⚠️ Unable to reach the enquiry server right now. Please call us directly at **8072294235**, email **teambklassociation0003@gmail.com**, or open our [Application Form](apply.html).`;
            addBotMessage(failMsg);
          }
        });
      }
    }

    function isContactRequest(message) {
      var lower = (message || '').toLowerCase();
      // Informational contact queries (email, phone, office hours) should answer with helpline info first
      var infoWords = ['email', 'mail', 'hours', 'timing', 'address', 'location', 'office', 'phone number', 'helpline'];
      if (infoWords.some(function(w) { return lower.includes(w); }) && !lower.includes('call me') && !lower.includes('callback') && !lower.includes('talk to')) {
        return false;
      }
      var keywords = ['talk to', 'speak to', 'speak with', 'expert', 'agent', 'representative', 'human', 'call me', 'callback', 'request call', 'பேச', 'அழைக்க'];
      return keywords.some(function(k) { return lower.includes(k); });
    }

    function showError(message) {
      if (!errorMessage) return;
      errorMessage.textContent = message;
      errorMessage.classList.add('active');
      setTimeout(function() { hideError(); }, 4000);
    }

    function hideError() {
      if (errorMessage) errorMessage.classList.remove('active');
    }

    function scrollToBottom() {
      setTimeout(function() {
        if (chatMessages) {
          chatMessages.scrollTop = chatMessages.scrollHeight;
        }
      }, 50);
    }

    function formatTime(date) {
      try {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (e) {
        return '';
      }
    }

    function escapeHtml(text) {
      var div = document.createElement('div');
      div.textContent = text || '';
      return div.innerHTML;
    }

    function formatBotMessage(text) {
      if (!text) return '';
      var s = escapeHtml(String(text));
      s = s.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/\*(.*?)\*/g, '<em>$1</em>');
      s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, function(_m, label, rawUrl) {
        var url = String(rawUrl || '').trim();
        var isSafe = /^(https?:\/\/|mailto:|tel:|#|[a-z0-9_\-\/]+\.html([?#].*)?$)/i.test(url);
        if (!isSafe) return label;
        return '<a href="' + url + '" style="color: var(--primary-navy); font-weight: 700; text-decoration: underline;">' + label + '</a>';
      });
      s = s.replace(/\n/g, '<br>');
      return s;
    }
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChatbot);
  } else {
    initChatbot();
  }

})();
