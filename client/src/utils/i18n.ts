export type Language = 'en' | 'mr' | 'hi';

export interface Strings {
  subtitle: string;
  online: string;
  offline: string;
  stationLabel: string;
  destinationLabel: string;
  languageLabel: string;
  languageEnglish: string;
  languageMarathi: string;
  languageHindi: string;
  purpleLine: string;
  aquaLine: string;
  legendLabel: string;
  catGate: string;
  catStation: string;
  catTicket: string;
  catLift: string;
  catStairs: string;
  liftFirst: string;
  liftFirstHint: string;
  inFront: string;
  inFrontHint: string;
  showWay: string;
  finding: string;
  snapSignboard: string;
  speak: string;
  listening: string;
  readAloud: string;
  floorMap: string;
  chooseFloor: string;
  stepCounter: string;
  youAreHere: string;
  youAreHerePrefix: string;
  nextStep: string;
  routeTo: string;
  aiRoute: string;
  savedRoute: string;
  offlineRoute: string;
  snapTitle: string;
  snapHint: string;
  choosePhoto: string;
  findingRoute: string;
  close: string;
  cameraError: string;
  compressError: string;
  voiceUnsupported: string;
  view3d: string;
  view2d: string;
  allLevels: string;
  thisFloor: string;
  resetView: string;
  filterAll: string;
  filterPlatforms: string;
  filterStairs: string;
  filterLifts: string;
  filterTickets: string;
  filterDoors: string;
  interactHint: string;
  setMyLocation: string;
  goToFloor: string;
  expand3d: string;
  collapse3d: string;
  floorLabel: string;
  showTags: string;
  routeSummary: string;
  fromLabel: string;
  toLabel: string;
  floorsCount: string;
  singleFloor: string;
  liftModeBadge: string;
  standardModeBadge: string;
  lowConfidenceNotice: string;
  prevStep: string;
  activeInstruction: string;
  preparingPhoto: string;
  fareGateBadge: string;
  aiUnavailableNotice: string;
  aiTimeoutNotice: string;
  cameraOfflineHint: string;
  mapLoadError: string;
  exploreStationHint: string;
}

const en: Strings = {
  subtitle: 'Pune Metro Indoor Wayfinding',
  online: 'Online',
  offline: 'Offline',
  stationLabel: 'Station you are at',
  destinationLabel: 'Where to go',
  languageLabel: 'Language',
  languageEnglish: 'English',
  languageMarathi: 'मराठी',
  languageHindi: 'हिन्दी',
  purpleLine: 'Purple',
  aquaLine: 'Aqua',
  legendLabel: 'Map legend',
  catGate: 'Entry / Exit gates',
  catStation: 'Stations — out of the train',
  catTicket: 'Ticket counter & fare gates',
  catLift: 'Lifts / elevators',
  catStairs: 'Stairs & escalators',
  liftFirst: 'Lift-First Mode',
  liftFirstHint: 'Use lifts instead of stairs or escalators.',
  inFront: "What's in front of you?",
  inFrontHint: 'Tap to drop your pin — works with zero signal.',
  showWay: 'Show Way!',
  finding: 'Finding…',
  snapSignboard: 'Snap Signboard',
  speak: 'Speak',
  listening: 'Listening…',
  readAloud: 'Read step aloud',
  floorMap: 'Floor map',
  chooseFloor: 'Choose floor',
  stepCounter: 'Step {n} of {total}',
  youAreHere: 'You are here',
  youAreHerePrefix: 'You are here: {place}',
  nextStep: 'Next Step',
  routeTo: 'Route to {place}',
  aiRoute: 'AI route',
  savedRoute: 'Saved route',
  offlineRoute: 'Offline route',
  snapTitle: 'Snap a signboard',
  snapHint: 'Take a photo of a station sign, lift panel or QR ticket. We shrink it before sending.',
  choosePhoto: 'Choose or take photo',
  findingRoute: 'Finding your route…',
  close: 'Close',
  cameraError: 'Could not read that photo. Try another one.',
  compressError: 'Could not shrink that photo. Try another one.',
  voiceUnsupported: 'Voice input is not supported in this browser',
  view3d: '3D Isometric',
  view2d: '2D Floor',
  allLevels: 'Nearby Floors',
  thisFloor: 'This Floor',
  resetView: 'Reset',
  filterAll: 'All',
  filterPlatforms: 'Platforms',
  filterStairs: 'Stairs',
  filterLifts: 'Lifts',
  filterTickets: 'Tickets',
  filterDoors: 'Doors',
  interactHint: 'Drag to rotate • Scroll/pinch to zoom • Tap items inside',
  setMyLocation: 'Set as My Location',
  goToFloor: 'Go to {level}',
  expand3d: 'Expand 3D View',
  collapse3d: 'Close Fullscreen',
  floorLabel: 'Floor {level}',
  showTags: 'Show Tags',
  routeSummary: 'Route summary',
  fromLabel: 'From',
  toLabel: 'To',
  floorsCount: '{n} floors',
  singleFloor: 'Same floor',
  liftModeBadge: 'Lift accessible',
  standardModeBadge: 'Escalator & stairs',
  lowConfidenceNotice:
    'Signboard match had low confidence — using your selected fallback landmark. Pick another landmark below if needed.',
  prevStep: 'Previous',
  activeInstruction: 'Current step',
  preparingPhoto: 'Compressing photo…',
  fareGateBadge: 'Fare gate scan',
  aiUnavailableNotice:
    'Photo/voice AI is unavailable right now — showing offline map route from your selected landmark.',
  aiTimeoutNotice:
    'Photo/voice AI took too long to respond — showing offline map route from your selected landmark.',
  cameraOfflineHint:
    'You appear offline. Photo recognition needs signal; tap your landmark below for instant offline directions.',
  mapLoadError: 'Could not load this floor map right now.',
  exploreStationHint:
    'Explore station floors below or pick what is in front of you for turn-by-turn directions.',
};

const mr: Strings = {
  subtitle: 'पुणे मेट्रो इनडोर मार्गदर्शन',
  online: 'ऑनलाइन',
  offline: 'ऑफलाइन',
  stationLabel: 'तुम्ही कुठल्या स्टेशनला आहात',
  destinationLabel: 'कुठे जायचे आहे',
  languageLabel: 'भाषा',
  languageEnglish: 'English',
  languageMarathi: 'मराठी',
  languageHindi: 'हिन्दी',
  purpleLine: 'पर्पल',
  aquaLine: 'अक्वा',
  legendLabel: 'नकाशाची किली',
  catGate: 'प्रवेश / बाहेर पडण्याचे गेट',
  catStation: 'स्टेशन — ट्रेनमधून बाहेर',
  catTicket: 'तिकीट काउंटर व टर्नस्टाइल',
  catLift: 'लिफ्ट',
  catStairs: 'पायऱ्या व एस्कॅलेटर',
  liftFirst: 'लिफ्ट-फर्स्ट मोड',
  liftFirstHint: 'पायऱ्या किंवा एस्कॅलेटरऐवजी लिफ्ट वापरा.',
  inFront: 'तुम्हासमोर काय आहे?',
  inFrontHint: 'पिन ठेवण्यासाठी टॅप करा — सिग्नल नसतानाही काम करते.',
  showWay: 'मार्ग दाखवा!',
  finding: 'मार्ग शोधत आहोत…',
  snapSignboard: 'साइनबोर्डचा फोटो',
  speak: 'बोला',
  listening: 'ऐकत आहोत…',
  readAloud: 'पायरी वाचून दाखवा',
  floorMap: 'मजल्याचा नकाशा',
  chooseFloor: 'मजला निवडा',
  stepCounter: 'पायरी {n} / {total}',
  youAreHere: 'तुम्ही येथे आहात',
  youAreHerePrefix: 'तुम्ही येथे आहात: {place}',
  nextStep: 'पुढची पायरी',
  routeTo: '{place} कडे मार्ग',
  aiRoute: 'AI मार्ग',
  savedRoute: 'जतन केलेला मार्ग',
  offlineRoute: 'ऑफलाइन मार्ग',
  snapTitle: 'साइनबोर्डचा फोटो घ्या',
  snapHint: 'स्टेशनचे चिन्ह, लिफ्ट पॅनेल किंवा QR तिकीटाचा फोटो घ्या. पाठवण्यापूर्वी आकार लहान करतो.',
  choosePhoto: 'फोटो निवडा किंवा घ्या',
  findingRoute: 'तुमचा मार्ग शोधत आहोत…',
  close: 'बंद करा',
  cameraError: 'हा फोटो वाचता आला नाही. दुसरा प्रयत्न करा.',
  compressError: 'हा फोटो लहान करता आला नाही. दुसरा प्रयत्न करा.',
  voiceUnsupported: 'या ब्राउझरमध्ये वॉइस इनपुट समर्थित नाही',
  view3d: '3D आयसोमेट्रिक',
  view2d: '2D नकाशा',
  allLevels: 'जवळचे मजले',
  thisFloor: 'हा मजला',
  resetView: 'रीसेट',
  filterAll: 'सर्व',
  filterPlatforms: 'प्लॅटफॉर्म',
  filterStairs: 'पायऱ्या',
  filterLifts: 'लिफ्ट',
  filterTickets: 'तिकीट',
  filterDoors: 'दरवाजे',
  interactHint: 'फिरवण्यासाठी ड्रॅग करा • झूम करा • आतील भागावर टॅप करा',
  setMyLocation: 'मी येथे आहे',
  goToFloor: '{level} वर जा',
  expand3d: 'मोठा 3D नकाशा',
  collapse3d: 'पूर्ण स्क्रीन बंद करा',
  floorLabel: 'मजला {level}',
  showTags: 'टॅग दाखवा',
  routeSummary: 'मार्ग सारांश',
  fromLabel: 'पासून',
  toLabel: 'पर्यंत',
  floorsCount: '{n} मजले',
  singleFloor: 'हाच मजला',
  liftModeBadge: 'लिफ्ट मार्ग',
  standardModeBadge: 'एस्कॅलेटर व पायऱ्या',
  lowConfidenceNotice:
    'साइनबोर्डची खात्री कमी होती — जवळचे ठिकाण निवडले आहे. गरज असल्यास खाली दुसरे ठिकाण निवडा.',
  prevStep: 'मागील',
  activeInstruction: 'सध्याची पायरी',
  preparingPhoto: 'फोटो तयार करत आहोत…',
  fareGateBadge: 'तिकीट / QR गेट',
  aiUnavailableNotice: 'फोटो/आवाज AI सध्या उपलब्ध नाही — निवडलेल्या ठिकाणापासून ऑफलाइन मार्ग दाखवत आहोत.',
  aiTimeoutNotice: 'AI प्रतिसादाला वेळ लागला — निवडलेल्या ठिकाणापासून ऑफलाइन मार्ग दाखवत आहोत.',
  cameraOfflineHint:
    'तुम्ही ऑफलाइन आहात. फोटो ओळखीसाठी इंटरनेट लागते; त्वरित ऑफलाइन मार्गासाठी खाली तुमचे ठिकाण निवडा.',
  mapLoadError: 'सध्या या मजल्याचा नकाशा लोड होऊ शकला नाही.',
  exploreStationHint: 'खाली मजल्यांचा नकाशा पहा किंवा मार्गदर्शनासाठी तुमच्यासमोरील खूण निवडा.',
};

const hi: Strings = {
  subtitle: 'पुणे मेट्रो इनडोर मार्गदर्शन',
  online: 'ऑनलाइन',
  offline: 'ऑफ़लाइन',
  stationLabel: 'आप किस स्टेशन पर हैं',
  destinationLabel: 'कहाँ जाना है',
  languageLabel: 'भाषा',
  languageEnglish: 'English',
  languageMarathi: 'मराठी',
  languageHindi: 'हिन्दी',
  purpleLine: 'पर्पल',
  aquaLine: 'अक्वा',
  legendLabel: 'नक्शे की कुंजी',
  catGate: 'प्रवेश / निकासी गेट',
  catStation: 'स्टेशन — ट्रेन से बाहर',
  catTicket: 'टिकट काउंटर और टर्नस्टाइल',
  catLift: 'लिफ्ट',
  catStairs: 'सीढ़ियाँ और एस्केलेटर',
  liftFirst: 'लिफ्ट-फर्स्ट मोड',
  liftFirstHint: 'सीढ़ियों या एस्केलेटर के बजाय लिफ्ट का उपयोग करें।',
  inFront: 'आपके सामने क्या है?',
  inFrontHint: 'पिन लगाने के लिए टैप करें — बिना सिग्नल भी काम करता है।',
  showWay: 'मार्ग दिखाएँ!',
  finding: 'मार्ग खोज रहे हैं…',
  snapSignboard: 'साइनबोर्ड की फ़ोटो',
  speak: 'बोलें',
  listening: 'सुन रहे हैं…',
  readAloud: 'चरण पढ़कर सुनाएँ',
  floorMap: 'मंज़िल का नक्शा',
  chooseFloor: 'मंज़िल चुनें',
  stepCounter: 'चरण {n} / {total}',
  youAreHere: 'आप यहाँ हैं',
  youAreHerePrefix: 'आप यहाँ हैं: {place}',
  nextStep: 'अगला चरण',
  routeTo: '{place} की ओर मार्ग',
  aiRoute: 'AI मार्ग',
  savedRoute: 'सहेजा गया मार्ग',
  offlineRoute: 'ऑफ़लाइन मार्ग',
  snapTitle: 'साइनबोर्ड की फ़ोटो लें',
  snapHint: 'स्टेशन संकेत, लिफ्ट पैनल या QR टिकट की फ़ोटो लें। भेजने से पहले आकार छोटा कर देंगे।',
  choosePhoto: 'फ़ोटो चुनें या लें',
  findingRoute: 'आपका मार्ग खोज रहे हैं…',
  close: 'बंद करें',
  cameraError: 'यह फ़ोटो पढ़ी नहीं जा सकी। दूसरी आज़माएँ।',
  compressError: 'इस फ़ोटो का आकार छोटा नहीं किया जा सका। दूसरी आज़माएँ।',
  voiceUnsupported: 'इस ब्राउज़र में वॉइस इनपुट समर्थित नहीं है',
  view3d: '3D आइसोमेट्रिक',
  view2d: '2D नक्शा',
  allLevels: 'आसपास की मंज़िलें',
  thisFloor: 'यह मंज़िल',
  resetView: 'रीसेट',
  filterAll: 'सभी',
  filterPlatforms: 'प्लेटफ़ॉर्म',
  filterStairs: 'सीढ़ियाँ',
  filterLifts: 'लिफ़्ट',
  filterTickets: 'टिकट',
  filterDoors: 'दरवाज़े',
  interactHint: 'घुमाने के लिए खींचें • ज़ूम करें • अंदर किसी हिस्से पर टैप करें',
  setMyLocation: 'मैं यहाँ हूँ',
  goToFloor: '{level} पर जाएँ',
  expand3d: 'बड़ा 3D दृश्य',
  collapse3d: 'फ़ुलस्क्रीन बंद करें',
  floorLabel: 'मंज़िल {level}',
  showTags: 'टैग दिखाएँ',
  routeSummary: 'मार्ग सारांश',
  fromLabel: 'से',
  toLabel: 'तक',
  floorsCount: '{n} मंज़िलें',
  singleFloor: 'यही मंज़िल',
  liftModeBadge: 'लिफ़्ट मार्ग',
  standardModeBadge: 'एस्केलेटर व सीढ़ियाँ',
  lowConfidenceNotice:
    'साइनबोर्ड की पहचान अनिश्चित थी — चुने हुए निकटतम स्थान का उपयोग किया गया है। ज़रूरत हो तो नीचे दूसरा स्थान चुनें।',
  prevStep: 'पिछला',
  activeInstruction: 'वर्तमान चरण',
  preparingPhoto: 'फ़ोटो तैयार कर रहे हैं…',
  fareGateBadge: 'टिकट / QR गेट',
  aiUnavailableNotice: 'फ़ोटो/आवाज़ AI अभी उपलब्ध नहीं है — चयनित स्थान से ऑफ़लाइन मार्ग दिखाया जा रहा है।',
  aiTimeoutNotice: 'AI से जवाब आने में देरी हुई — चयनित स्थान से ऑफ़लाइन मार्ग दिखाया जा रहा है।',
  cameraOfflineHint:
    'आप ऑफ़लाइन हैं। फ़ोटो पहचान के लिए इंटरनेट चाहिए; तुरंत ऑफ़लाइन मार्ग के लिए नीचे अपना स्थान चुनें।',
  mapLoadError: 'अभी इस मंज़िल का नक्शा लोड नहीं हो सका।',
  exploreStationHint: 'नीचे मंज़िल का नक्शा देखें या दिशा-निर्देश के लिए अपने सामने का स्थान चुनें।',
};

const dictionaries: Record<Language, Strings> = { en, mr, hi };

export function strings(language: Language): Strings {
  return dictionaries[language] ?? en;
}
