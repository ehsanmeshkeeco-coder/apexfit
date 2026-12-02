import type { Language, NavSection } from '../types/fitness';

export interface Translations {
  brand: string;
  nav: Record<NavSection, string>;
  common: {
    save: string;
    cancel: string;
    delete: string;
    add: string;
    loading: string;
    retry: string;
    confirm: string;
    approve: string;
    dismiss: string;
    edit: string;
    search: string;
    today: string;
    kcal: string;
    kg: string;
    cm: string;
    ml: string;
    protein: string;
    carbs: string;
    fat: string;
    fiber: string;
    raw: string;
    cooked: string;
    prepared: string;
    verifiedDb: string;
    estimate: string;
    more: string;
    close: string;
    languageToggle: string;
  };
  dashboard: {
    title: string;
    scanMeal: string;
    startWorkout: string;
    currentWeight: string;
    targetWeight: string;
    dailyCalories: string;
    remaining: string;
    overTarget: string;
    macrosToday: string;
    waterIntake: string;
    weeklyWorkouts: string;
    dailySteps: string;
    sleepDuration: string;
    recoveryStatus: string;
    nonMedicalNote: string;
    dailyCheckIn: string;
    saveCheckIn: string;
    weightWaistChart: string;
    strengthChart: string;
    adherenceChart: string;
    intelligenceBrief: string;
    viewAnalytics: string;
    todaysSession: string;
  };
  workout: {
    title: string;
    companionMode: string;
    programsTab: string;
    libraryTab: string;
    historyTab: string;
    startSession: string;
    completeSession: string;
    previousSession: string;
    recommendedNext: string;
    logSet: string;
    weightKg: string;
    reps: string;
    rir: string;
    restTimer: string;
    voiceCommandPlaceholder: string;
    runVoiceCmd: string;
    listenMic: string;
    stopMic: string;
    substitutes: string;
    instructions: string;
    commonMistakes: string;
    personalRecords: string;
    weeklyVolume: string;
    activeProgram: string;
    activateProgram: string;
  };
  nutrition: {
    title: string;
    foodScanner: string;
    dailyLog: string;
    foodDatabase: string;
    scanTitle: string;
    scanSubtitle: string;
    uploadPhoto: string;
    useSamplePhoto: string;
    analyzeMeal: string;
    analyzing: string;
    confirmAndSave: string;
    mealSlot: string;
    breakfast: string;
    lunch: string;
    dinner: string;
    snack: string;
    addFood: string;
    addCustomFood: string;
    grams: string;
    allOrigins: string;
    persianFoods: string;
    internationalFoods: string;
    allStates: string;
    confidence: string;
    rawCookedHint: string;
  };
  budget: {
    title: string;
    subtitle: string;
    monthlyBudget: string;
    maxPrepTime: string;
    mealsPerDay: string;
    regeneratePlan: string;
    dailyCost: string;
    weeklyCost: string;
    monthlyProjected: string;
    withinBudget: string;
    overBudget: string;
    priceEstimateNotice: string;
    mealPlanTab: string;
    shoppingListTab: string;
    proteinRankingTab: string;
    priceDatabaseTab: string;
    costPer30gProtein: string;
    logMealToToday: string;
    updatePrice: string;
    swapExclude: string;
  };
  transformation: {
    title: string;
    subtitle: string;
    measurementsTab: string;
    photosTab: string;
    compareTab: string;
    guideTab: string;
    logMeasurements: string;
    uploadProgressPhoto: string;
    front: string;
    side: string;
    back: string;
    runVisualAnalysis: string;
    compareSelected: string;
    privacyBadge: string;
    safetyDisclaimer: string;
  };
  analytics: {
    title: string;
    subtitle: string;
    plateauStatus: string;
    weeklyReports: string;
    generateReport: string;
    recoverySupplements: string;
    observedPattern: string;
    supportingData: string;
    explanation: string;
    suggestedAction: string;
    evaluationPeriod: string;
    addSupplement: string;
    supplementDisclaimer: string;
  };
  coach: {
    title: string;
    subtitle: string;
    inputPlaceholder: string;
    send: string;
    clearChat: string;
    toolsQueried: string;
    approvalRequired: string;
    quickPrompts: string[];
  };
  profile: {
    title: string;
    subtitle: string;
    personalStats: string;
    trainingSetup: string;
    nutritionTargets: string;
    recalculateTargets: string;
    notifications: string;
    privacySecurity: string;
    passcodeTitle: string;
    exportJson: string;
    resetData: string;
    changeHistory: string;
  };
}

export const DICTIONARY: Record<Language, Translations> = {
  en: {
    brand: 'Kinetix',
    nav: {
      dashboard: 'Dashboard',
      workout: 'Workout Companion',
      nutrition: 'Nutrition & Scanner',
      'meal-planner': 'Meal Budget Optimizer',
      transformation: 'Transformation Studio',
      analytics: 'Progress Analytics',
      coach: 'AI Coach',
      profile: 'Profile & Settings',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      add: 'Add',
      loading: 'Loading...',
      retry: 'Retry',
      confirm: 'Confirm',
      approve: 'Approve Change',
      dismiss: 'Dismiss',
      edit: 'Edit',
      search: 'Search',
      today: 'Today',
      kcal: 'kcal',
      kg: 'kg',
      cm: 'cm',
      ml: 'ml',
      protein: 'Protein',
      carbs: 'Carbs',
      fat: 'Fat',
      fiber: 'Fiber',
      raw: 'Raw',
      cooked: 'Cooked',
      prepared: 'Prepared',
      verifiedDb: 'Verified DB',
      estimate: 'Estimate',
      more: 'More',
      close: 'Close',
      languageToggle: 'فارسی',
    },
    dashboard: {
      title: 'Personal Fitness OS',
      scanMeal: 'Scan Meal Photo',
      startWorkout: 'Start Workout',
      currentWeight: 'Current Weight',
      targetWeight: 'Target',
      dailyCalories: 'Daily Calories',
      remaining: 'remaining',
      overTarget: 'over target',
      macrosToday: 'Macronutrients Today',
      waterIntake: 'Water Intake',
      weeklyWorkouts: 'Weekly Workouts',
      dailySteps: 'Daily Steps',
      sleepDuration: 'Sleep',
      recoveryStatus: 'Readiness',
      nonMedicalNote: 'Self-reported estimate, not a clinical score',
      dailyCheckIn: 'Daily Recovery Check-In',
      saveCheckIn: 'Save Check-In',
      weightWaistChart: 'Weight & Waist Trend',
      strengthChart: 'Strength Progression (Est. 1RM)',
      adherenceChart: 'Calorie & Protein Adherence',
      intelligenceBrief: 'Fitness Intelligence Brief',
      viewAnalytics: 'Open Analytics',
      todaysSession: "Today's Scheduled Session",
    },
    workout: {
      title: 'Workout Companion',
      companionMode: 'Active Session',
      programsTab: 'Programs',
      libraryTab: 'Exercise Library',
      historyTab: 'History & PRs',
      startSession: 'Start Session',
      completeSession: 'Finish Workout',
      previousSession: 'Previous Session',
      recommendedNext: 'Overload Target',
      logSet: 'Log Set',
      weightKg: 'Weight (kg)',
      reps: 'Reps',
      rir: 'RIR',
      restTimer: 'Rest Timer',
      voiceCommandPlaceholder: 'Say or type: "I completed 10 reps with 40 kilograms"',
      runVoiceCmd: 'Run',
      listenMic: 'Voice Input',
      stopMic: 'Stop Listening',
      substitutes: 'Equipment Substitutes',
      instructions: 'Technique Cues',
      commonMistakes: 'Common Mistakes',
      personalRecords: 'Personal Records (Est. 1RM)',
      weeklyVolume: 'Weekly Muscle Volume (Sets)',
      activeProgram: 'Active Program',
      activateProgram: 'Set Active',
    },
    nutrition: {
      title: 'Nutrition & AI Food Scanner',
      foodScanner: 'AI Meal Scanner',
      dailyLog: 'Daily Log',
      foodDatabase: 'Persian & Global Foods',
      scanTitle: 'Multimodal AI Meal Scanner',
      scanSubtitle: 'Photograph or upload any meal — including Iranian dishes — to estimate portions and verify against structured database macros before saving.',
      uploadPhoto: 'Upload / Capture Meal Photo',
      useSamplePhoto: 'Test with Persian Meal Photo',
      analyzeMeal: 'Analyze Meal Photo',
      analyzing: 'Analyzing ingredients & portions...',
      confirmAndSave: 'Confirm & Save to Log',
      mealSlot: 'Meal Slot',
      breakfast: 'Breakfast',
      lunch: 'Lunch',
      dinner: 'Dinner',
      snack: 'Snack',
      addFood: 'Log Food',
      addCustomFood: 'New Custom Food',
      grams: 'Grams',
      allOrigins: 'All Origins',
      persianFoods: 'Persian / Iranian',
      internationalFoods: 'International',
      allStates: 'All States',
      confidence: 'Confidence',
      rawCookedHint: 'Always verify Raw vs Cooked weight — cooked chicken breast has ~31g protein/100g vs ~22.5g raw.',
    },
    budget: {
      title: 'AI Nutrition Budget Optimizer',
      subtitle: 'Optimize daily macros and grocery spending using verified food values, ingredient reuse, and local market prices.',
      monthlyBudget: 'Monthly Food Budget',
      maxPrepTime: 'Max Prep Time (min)',
      mealsPerDay: 'Meals / Day',
      regeneratePlan: 'Optimize Plan',
      dailyCost: 'Daily Cost',
      weeklyCost: 'Weekly Grocery',
      monthlyProjected: 'Monthly Projected',
      withinBudget: 'Within budget',
      overBudget: 'Above budget',
      priceEstimateNotice: 'Some items use estimated market prices. Update local prices in the Market Prices tab for exact costs.',
      mealPlanTab: 'Optimized Meals',
      shoppingListTab: 'Weekly Shopping List',
      proteinRankingTab: 'Protein Value Ranking',
      priceDatabaseTab: 'Local Market Prices',
      costPer30gProtein: 'Cost / 30g Protein',
      logMealToToday: 'Log Meal to Today',
      updatePrice: 'Update Price',
      swapExclude: 'Exclude & Swap',
    },
    transformation: {
      title: 'Transformation Studio',
      subtitle: 'Private measurements, encrypted progress photos, standardized lighting guide, and side-by-side visual review.',
      measurementsTab: 'Body Measurements',
      photosTab: 'Private Photo Vault',
      compareTab: 'Side-by-Side Workspace',
      guideTab: 'Photo Standardization Guide',
      logMeasurements: 'Log Measurements',
      uploadProgressPhoto: 'Upload Encrypted Photo',
      front: 'Front',
      side: 'Side',
      back: 'Back',
      runVisualAnalysis: 'Run Optional AI Visual Review',
      compareSelected: 'Compare Selected Photos',
      privacyBadge: 'AES-256-GCM Encrypted at Rest',
      safetyDisclaimer: 'AI visual reviews provide approximate coaching impressions only — never clinical body-fat measurements or medical diagnoses.',
    },
    analytics: {
      title: 'Progress Analytics & Plateau Engine',
      subtitle: 'Rolling-window trend evaluation distinguishing body recomposition from real plateaus, plus 10-point weekly reviews.',
      plateauStatus: 'Plateau & Optimization Engine',
      weeklyReports: 'AI Weekly Reports',
      generateReport: 'Generate Weekly Report',
      recoverySupplements: 'Recovery & Supplements',
      observedPattern: 'Observed Pattern',
      supportingData: 'Supporting Data',
      explanation: 'Explanation',
      suggestedAction: 'Suggested Action',
      evaluationPeriod: 'Evaluation Window',
      addSupplement: 'Add Supplement',
      supplementDisclaimer: 'Personal tracking log only — Kinetix never prescribes supplements or medications.',
    },
    coach: {
      title: 'AI Fitness Coach',
      subtitle: 'Context-aware bodybuilding coach & sports nutritionist connected directly to your live profile, workouts, nutrition, and recovery.',
      inputPlaceholder: 'Ask about your bench press progression, calorie targets, Persian meals, or weekly report...',
      send: 'Send',
      clearChat: 'Clear Conversation',
      toolsQueried: 'Live Data Tools Consulted',
      approvalRequired: 'Permission Required Before Changing Plan',
      quickPrompts: [
        'Analyze my progress and check if I am recomposing or plateauing',
        'What should I aim for on Bench Press in my next Full Body A session?',
        'How is my protein and calorie adherence this week?',
        'Generate my 10-point weekly coaching review',
      ],
    },
    profile: {
      title: 'Profile & Settings',
      subtitle: 'Every physical metric, target, budget, reminder, and privacy preference is editable and synchronized across all modules.',
      personalStats: 'Body & Personal Profile',
      trainingSetup: 'Training Structure',
      nutritionTargets: 'Daily Nutrition & Activity Targets',
      recalculateTargets: 'Recalculate Science Targets',
      notifications: 'Intelligent Reminders',
      privacySecurity: 'Privacy, Passcode & Data Control',
      passcodeTitle: 'Personal Passcode Lock',
      exportJson: 'Export All Data (JSON)',
      resetData: 'Delete Personal Logs',
      changeHistory: 'Plan Change History',
    },
  },
  fa: {
    brand: 'کینتیکس',
    nav: {
      dashboard: 'داشبورد',
      workout: 'همراه تمرین',
      nutrition: 'تغذیه و اسکن غذا',
      'meal-planner': 'برنامه غذایی اقتصادی',
      transformation: 'استودیو تغییر فرم',
      analytics: 'تحلیل پیشرفت و استاپ',
      coach: 'مربی هوش مصنوعی',
      profile: 'پروفایل و تنظیمات',
    },
    common: {
      save: 'ذخیره',
      cancel: 'انصراف',
      delete: 'حذف',
      add: 'افزودن',
      loading: 'در حال بارگذاری...',
      retry: 'تلاش مجدد',
      confirm: 'تایید',
      approve: 'تایید تغییر برنامه',
      dismiss: 'رد پیشنهاد',
      edit: 'ویرایش',
      search: 'جستجو',
      today: 'امروز',
      kcal: 'کالری',
      kg: 'کیلوگرم',
      cm: 'سانتی‌متر',
      ml: 'میلی‌لیتر',
      protein: 'پروتئین',
      carbs: 'کربوهیدرات',
      fat: 'چربی',
      fiber: 'فیبر',
      raw: 'خام',
      cooked: 'پخته',
      prepared: 'آماده',
      verifiedDb: 'دیتابیس معتبر',
      estimate: 'تخمینی',
      more: 'بیشتر',
      close: 'بستن',
      languageToggle: 'English',
    },
    dashboard: {
      title: 'سیستم جامع تناسب اندام شخصی',
      scanMeal: 'اسکن عکس غذا',
      startWorkout: 'شروع تمرین امروز',
      currentWeight: 'وزن فعلی',
      targetWeight: 'هدف',
      dailyCalories: 'کالری امروز',
      remaining: 'باقیمانده',
      overTarget: 'بیش از هدف',
      macrosToday: 'درشت‌مغذی‌های امروز',
      waterIntake: 'مصرف آب',
      weeklyWorkouts: 'تمرینات هفته',
      dailySteps: 'قدم‌های امروز',
      sleepDuration: 'خواب دیشب',
      recoveryStatus: 'آمادگی بدن',
      nonMedicalNote: 'برآورد خوداظهاری؛ شاخص پزشکی نیست',
      dailyCheckIn: 'چک‌این روزانه ریکاوری',
      saveCheckIn: 'ثبت ریکاوری',
      weightWaistChart: 'روند وزن و دور کمر',
      strengthChart: 'پیشرفت قدرت (تخمین 1RM)',
      adherenceChart: 'پایبندی کالری و پروتئین',
      intelligenceBrief: 'خلاصه هوش تحلیلی',
      viewAnalytics: 'مشاهده تحلیل کامل',
      todaysSession: 'جلسه تمرینی پیشنهادی امروز',
    },
    workout: {
      title: 'همراه هوشمند تمرین',
      companionMode: 'جلسه فعال',
      programsTab: 'برنامه‌ها',
      libraryTab: 'بانک حرکات',
      historyTab: 'سوابق و رکوردها',
      startSession: 'شروع جلسه',
      completeSession: 'پایان و ثبت تمرین',
      previousSession: 'جلسه قبلی',
      recommendedNext: 'هدف اضافه‌بار تدریجی',
      logSet: 'ثبت ست',
      weightKg: 'وزنه (کیلوگرم)',
      reps: 'تکرار',
      rir: 'ذخیره تکرار (RIR)',
      restTimer: 'تایمر استراحت',
      voiceCommandPlaceholder: 'بگویید یا بنویسید: «۱۰ تکرار با ۴۰ کیلو زدم»',
      runVoiceCmd: 'اجرا',
      listenMic: 'فرمان صوتی',
      stopMic: 'توقف ضبط',
      substitutes: 'حرکات جایگزین',
      instructions: 'نکات تکنیکی اجرا',
      commonMistakes: 'اشتباهات رایج',
      personalRecords: 'رکوردهای شخصی (1RM)',
      weeklyVolume: 'حجم تمرینی هفتگی عضلات (ست)',
      activeProgram: 'برنامه فعال',
      activateProgram: 'فعال‌سازی برنامه',
    },
    nutrition: {
      title: 'تغذیه هوشمند و اسکنر غذا',
      foodScanner: 'اسکنر تصویری غذا',
      dailyLog: 'ثبت روزانه',
      foodDatabase: 'بانک غذاهای ایرانی و جهانی',
      scanTitle: 'تشخیص هوشمند غذا از روی عکس',
      scanSubtitle: 'از غذای خود (از جمله غذاهای ایرانی مانند قورمه‌سبزی، قیمه، زرشک‌پلو و کباب) عکس بگیرید و پیش از ذخیره وزن و ماکروها را تایید کنید.',
      uploadPhoto: 'آپلود یا ثبت عکس غذا',
      useSamplePhoto: 'تست با عکس غذای ایرانی',
      analyzeMeal: 'تحلیل تصویر غذا',
      analyzing: 'در حال شناسایی مواد و تخمین وزن...',
      confirmAndSave: 'تایید و ذخیره در گزارش امروز',
      mealSlot: 'وعده غذایی',
      breakfast: 'صبحانه',
      lunch: 'ناهار',
      dinner: 'شام',
      snack: 'میان‌وعده',
      addFood: 'افزودن به امروز',
      addCustomFood: 'افزودن غذای جدید',
      grams: 'گرم',
      allOrigins: 'همه غذاها',
      persianFoods: 'غذاهای ایرانی',
      internationalFoods: 'بین‌المللی',
      allStates: 'همه حالات',
      confidence: 'اطمینان تخمین',
      rawCookedHint: 'همیشه وزن خام و پخته را تفکیک کنید: هر ۱۰۰ گرم سینه مرغ پخته حدود ۳۱ گرم پروتئین دارد در حالی که خام آن حدود ۲۲.۵ گرم است.',
    },
    budget: {
      title: 'بهینه‌ساز بودجه و برنامه غذایی',
      subtitle: 'طراحی برنامه غذایی باکیفیت و مقرون‌به‌صرفه بر اساس مقادیر واقعی دیتابیس غذا و قیمت‌های محلی.',
      monthlyBudget: 'بودجه ماهانه غذا',
      maxPrepTime: 'حداکثر زمان پخت (دقیقه)',
      mealsPerDay: 'تعداد وعده در روز',
      regeneratePlan: 'بهینه‌سازی برنامه',
      dailyCost: 'هزینه روزانه',
      weeklyCost: 'خرید هفتگی',
      monthlyProjected: 'برآورد ماهانه',
      withinBudget: 'در محدوده بودجه',
      overBudget: 'بالاتر از بودجه',
      priceEstimateNotice: 'قیمت برخی اقلام تخمینی است. برای دقت کامل قیمت‌های فروشگاه خود را در تب قیمت بازار ثبت کنید.',
      mealPlanTab: 'وعده‌های بهینه',
      shoppingListTab: 'لیست خرید هفتگی',
      proteinRankingTab: 'مقایسه هزینه پروتئین',
      priceDatabaseTab: 'قیمت‌های بازار محلی',
      costPer30gProtein: 'هزینه هر ۳۰ گرم پروتئین',
      logMealToToday: 'ثبت این وعده در امروز',
      updatePrice: 'به‌روزرسانی قیمت',
      swapExclude: 'حذف و جایگزینی',
    },
    transformation: {
      title: 'استودیو تغییر فرم بدن',
      subtitle: 'ثبت اندازه‌های بدن، آرشیو رمزنگاری‌شده عکس‌های پیشرفت، راهنمای عکاسی استاندارد و مقایسه تصویری.',
      measurementsTab: 'اندازه‌گیری‌های بدن',
      photosTab: 'گالری خصوصی رمزنگاری‌شده',
      compareTab: 'فضای مقایسه دو عکس',
      guideTab: 'راهنمای استاندارد عکاسی',
      logMeasurements: 'ثبت اندازه‌ها',
      uploadProgressPhoto: 'آپلود عکس رمزنگاری‌شده',
      front: 'نمای روبرو',
      side: 'نمای نیم‌رخ',
      back: 'نمای پشت',
      runVisualAnalysis: 'تحلیل بصری اختیاری با هوش مصنوعی',
      compareSelected: 'مقایسه عکس‌های انتخاب‌شده',
      privacyBadge: 'رمزنگاری AES-256-GCM',
      safetyDisclaimer: 'تحلیل تصویری هوش مصنوعی صرفاً مشاهده تقریبی مربیگری است و جایگزین اندازه‌گیری بالینی درصد چربی یا تشخیص پزشکی نیست.',
    },
    analytics: {
      title: 'تحلیل پیشرفت و تشخیص استاپ',
      subtitle: 'ارزیابی روندهای میانگین متحرک برای تشخیص بازترکیب بدنی از استاپ واقعی، به همراه گزارش‌های هفتگی ۱۰ بخشی.',
      plateauStatus: 'موتور تشخیص استاپ و بهینه‌سازی',
      weeklyReports: 'گزارش‌های هفتگی هوشمند',
      generateReport: 'تولید گزارش هفتگی',
      recoverySupplements: 'ریکاوری و مکمل‌ها',
      observedPattern: 'الگوی مشاهده‌شده',
      supportingData: 'داده‌های پشتیبان',
      explanation: 'توضیح علمی',
      suggestedAction: 'اقدام پیشنهادی',
      evaluationPeriod: 'بازه ارزیابی',
      addSupplement: 'افزودن مکمل',
      supplementDisclaimer: 'صرفاً برای ثبت مکمل‌های شخصی شما؛ سیستم هیچ مکمل یا دارویی تجویز نمی‌کند.',
    },
    coach: {
      title: 'مربی هوشمند بدنسازی',
      subtitle: 'مربی علمی بدنسازی و متخصص تغذیه ورزشی با دسترسی مستقیم به پروفایل، تمرینات، تغذیه و ریکاوری شما.',
      inputPlaceholder: 'درباره پیشرفت پرس سینه، کالری روزانه، غذای ایرانی یا گزارش هفتگی بپرسید...',
      send: 'ارسال',
      clearChat: 'پاک کردن گفتگو',
      toolsQueried: 'ابزارهای داده بررسی‌شده',
      approvalRequired: 'نیاز به تایید شما پیش از تغییر برنامه',
      quickPrompts: [
        'روند پیشرفتم را تحلیل کن؛ آیا در فاز بازترکیب بدنی هستم یا استاپ؟',
        'در جلسه بعدی فول‌بادی A برای پرس سینه چه وزنه و تکراری بزنم؟',
        'پایبندی پروتئین و کالری این هفته‌ام چطور بوده است؟',
        'گزارش جامع ۱۰ بخشی این هفته را آماده کن',
      ],
    },
    profile: {
      title: 'پروفایل و تنظیمات',
      subtitle: 'تمام شاخص‌های بدنی، اهداف، بودجه، یادآورها و تنظیمات حریم خصوصی قابل ویرایش و همگام در کل سیستم هستند.',
      personalStats: 'مشخصات فردی و بدنی',
      trainingSetup: 'ساختار تمرین',
      nutritionTargets: 'اهداف روزانه تغذیه و فعالیت',
      recalculateTargets: 'محاسبه علمی مجدد اهداف',
      notifications: 'یادآورهای هوشمند',
      privacySecurity: 'حریم خصوصی، رمز عبور و مدیریت داده',
      passcodeTitle: 'قفل رمز عبور شخصی',
      exportJson: 'خروجی کامل داده‌ها (JSON)',
      resetData: 'حذف گزارش‌های شخصی',
      changeHistory: 'تاریخچه تغییرات برنامه',
    },
  },
};
