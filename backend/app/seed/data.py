"""Seed content for the Minya pilot: categories, people and realistic bilingual reports."""
from __future__ import annotations

CATEGORIES = [
    {
        "slug": "road_damage",
        "name_en": "Road Damage",
        "name_ar": "تلف الطرق",
        "description_en": "Potholes, cracks, collapsed asphalt and damaged road surfaces.",
        "description_ar": "حفر وشروخ وانهيارات في الأسفلت وتلف سطح الطريق.",
        "clip_prompt": "a photo of a damaged road with potholes, cracks and broken asphalt",
        "base_severity": 4.0,
        "color": "#B45309",
        "icon": "road",
        "sort_order": 1,
    },
    {
        "slug": "waste_accumulation",
        "name_en": "Waste Accumulation",
        "name_ar": "تراكم المخلفات",
        "description_en": "Piled garbage, overflowing containers and illegal dumping.",
        "description_ar": "تراكم القمامة وامتلاء الحاويات وإلقاء المخلفات في الشوارع.",
        "clip_prompt": "a photo of accumulated garbage, rubbish bags and waste on the street",
        "base_severity": 3.5,
        "color": "#4D7C0F",
        "icon": "trash",
        "sort_order": 2,
    },
    {
        "slug": "street_lighting",
        "name_en": "Street Lighting",
        "name_ar": "إنارة الشوارع",
        "description_en": "Dark or broken street lights, exposed wiring in lighting poles.",
        "description_ar": "أعمدة إنارة مطفأة أو تالفة وأسلاك مكشوفة في أعمدة الكهرباء.",
        "clip_prompt": "a photo of a street light, lamp post or outdoor lighting fixture",
        "base_severity": 3.0,
        "color": "#B7791F",
        "icon": "light",
        "sort_order": 3,
    },
    {
        "slug": "water_leakage",
        "name_en": "Water Leakage",
        "name_ar": "تسريب المياه",
        "description_en": "Burst pipes, leaking mains and sewage overflow onto the street.",
        "description_ar": "كسر في المواسير وتسريب مياه الشرب أو الصرف الصحي في الشارع.",
        "clip_prompt": "a photo of water leaking from a broken pipe onto the ground or street",
        "base_severity": 4.5,
        "color": "#1D6FB8",
        "icon": "water",
        "sort_order": 4,
    },
    {
        "slug": "sidewalk_damage",
        "name_en": "Sidewalk Damage",
        "name_ar": "تلف الأرصفة",
        "description_en": "Broken pavement tiles, unsafe kerbs and blocked walkways.",
        "description_ar": "بلاط مكسور وأرصفة غير آمنة تعيق المشاة.",
        "clip_prompt": "a photo of a damaged, cracked or broken sidewalk pavement",
        "base_severity": 2.5,
        "color": "#7C5CBF",
        "icon": "sidewalk",
        "sort_order": 5,
    },
    {
        "slug": "other",
        "name_en": "Other",
        "name_ar": "أخرى",
        "description_en": "Other public-space problems that need municipal attention.",
        "description_ar": "مشكلات أخرى في المرافق والمساحات العامة تحتاج تدخل البلدية.",
        "clip_prompt": "a photo of a general urban infrastructure or public space problem",
        "base_severity": 2.0,
        "color": "#6B7280",
        "icon": "alert",
        "sort_order": 6,
    },
]

CITIZENS = [
    ("Youssef Ibrahim", "youssef.ibrahim@example.com", "+201001234567", "Minya City Center"),
    ("Salma Mohamed Hassan", "salma.hassan@example.com", "+201012345678", "Shalaby"),
    ("Ahmed Abdelaziz", "ahmed.abdelaziz@example.com", "+201022345678", "Al-Hussainiya"),
    ("Mona Adel Fahmy", "mona.fahmy@example.com", "+201032345678", "New Minya"),
    ("Karim Salah Eldin", "karim.salah@example.com", "+201042345678", "Nile Corniche"),
    ("Hoda Mostafa", "hoda.mostafa@example.com", "+201052345678", "Minya City Center"),
    ("Mahmoud Gamal", "mahmoud.gamal@example.com", "+201062345678", "Bani Mazar"),
    ("Nada Ashraf", "nada.ashraf@example.com", "+201072345678", "Matay"),
    ("Omar Hesham", "omar.hesham@example.com", "+201082345678", "Samalut"),
    ("Rania Samir", "rania.samir@example.com", "+201092345678", "Abu Qirqas"),
    ("Tarek Nabil", "tarek.nabil@example.com", "+201102345678", "Shalaby"),
    ("Dina Wagih", "dina.wagih@example.com", "+201112345678", "Minya City Center"),
    ("Hassan Ali", "hassan.ali@example.com", "+201122345678", "Nile Corniche"),
    ("Aya Khaled", "aya.khaled@example.com", "+201132345678", "Al-Hussainiya"),
    ("Mostafa Zaki", "mostafa.zaki@example.com", "+201142345678", "New Minya"),
    ("Sara Ezzat", "sara.ezzat@example.com", "+201152345678", "Mallawi"),
    ("Khaled Fathy", "khaled.fathy@example.com", "+201162345678", "Minya City Center"),
    ("Mariam Youssef", "mariam.youssef@example.com", "+201172345678", "Shalaby"),
    ("Ali Sherif", "ali.sherif@example.com", "+201182345678", "Bani Mazar"),
    ("Esraa Hany", "esraa.hany@example.com", "+201192345678", "Minya City Center"),
    ("Amr Sobhy", "amr.sobhy@example.com", "+201202345678", "Samalut"),
    ("Nourhan Tarek", "nourhan.tarek@example.com", "+201212345678", "Al-Hussainiya"),
]

REVIEWERS = [
    ("Hazem El-Sayed", "hazem.elsayed@civicmind.gov.eg", "+201280000001"),
    ("Mariam Fouad", "mariam.fouad@civicmind.gov.eg", "+201280000002"),
]

ADMIN = ("Nour Abdelrahman", "admin@civicmind.gov.eg", "+201280000009")

DEMO_CITIZEN = ("Youssef Ibrahim", "citizen@civicmind.gov.eg", "+201001234567", "Minya City Center")
DEMO_PASSWORD = "Citizen123!"
STAFF_PASSWORD = "Reviewer123!"
ADMIN_PASSWORD = "Admin123!"

TEMPLATES: dict[str, list[dict]] = {
    "road_damage": [
        {"ar": ("حفرة كبيرة في منتصف الطريق", "حفرة بعمق كبير في منتصف الطريق تعيق حركة السيارات وتسبب أضراراً للمركبات، خاصة أمام مدخل الشارع."),
         "en": ("Large pothole in the middle of the road", "A deep pothole in the middle of the road is blocking traffic and damaging vehicles, right at the street entrance.")},
        {"ar": ("تلف الأسفلت بعد أعمال الحفر", "أعمال حفر في الشارع تُركت دون إعادة رصف، ما أدى إلى تلف الأسفلت وتراكم المياه."),
         "en": ("Asphalt damage after excavation works", "Excavation works were left without repaving, damaging the asphalt and leaving water to pool.")},
        {"ar": ("مطبات عشوائية غير مطابقة", "مطبات عشوائية غير مطابقة للمواصفات على الطريق الرئيسي تؤذي السيارات المارة."),
         "en": ("Non-standard speed bumps", "Random, non-standard speed bumps on the main road are damaging passing cars.")},
        {"ar": ("شروخ واسعة في الأسفلت", "شروخ واسعة وتشقق في سطح الأسفلت أمام محطة الوقود تمتد لعدة أمتار."),
         "en": ("Wide cracks in the asphalt", "Wide cracks and surface breakup in the asphalt in front of the petrol station, several metres long.")},
    ],
    "waste_accumulation": [
        {"ar": ("تراكم القمامة أمام المدرسة", "تراكم القمامة أمام بوابة المدرسة وانتشار الروائح الكريهة والحشرات مع بداية اليوم الدراسي."),
         "en": ("Garbage piled up in front of the school", "Garbage has piled up in front of the school gate, with bad smells and insects every morning.")},
        {"ar": ("مخلفات بناء على جانب الطريق", "مخلفات بناء وردم ملقاة على جانب الطريق تعيق حركة المشاة وتضيّق الشارع."),
         "en": ("Construction waste on the roadside", "Construction rubble dumped on the roadside blocks pedestrians and narrows the street.")},
        {"ar": ("أكياس قمامة متراكمة بجوار صندوق النظافة", "أكياس قمامة متراكمة بجوار صندوق النظافة منذ عدة أيام ولم يتم رفعها."),
         "en": ("Bags of rubbish next to the waste container", "Rubbish bags have been stacked next to the collection container for days and have not been picked up.")},
        {"ar": ("انتشار المخلفات في السوق الشعبي", "انتشار المخلفات والقمامة في السوق الشعبي بعد انتهاء البيع دون تنظيف."),
         "en": ("Waste spread across the popular market", "Waste and litter spread across the popular market after closing without any cleaning.")},
    ],
    "street_lighting": [
        {"ar": ("عمود إنارة مطفأ منذ أسبوعين", "عمود الإنارة في الشارع الرئيسي مطفأ منذ أسبوعين والشارع مظلم تماماً ليلاً."),
         "en": ("Street light off for two weeks", "The street light on the main street has been off for two weeks and the road is completely dark at night.")},
        {"ar": ("كابل كهربائي مكشوف في عمود الإنارة", "كابل كهربائي مكشوف في عمود الإنارة يشكل خطراً على المارة والأطفال."),
         "en": ("Exposed cable in the lighting pole", "An exposed electrical cable in the lighting pole is a hazard for pedestrians and children.")},
        {"ar": ("إنارة الشارع ضعيفة جداً", "إنارة الشارع ضعيفة جداً ولا تكفي لرؤية الطريق بعد غروب الشمس."),
         "en": ("Very weak street lighting", "Street lighting is far too weak to see the road after sunset.")},
        {"ar": ("عمود إنارة مائل", "عمود إنارة مائل بعد اصطدام سيارة به ويحتاج إلى تثبيت فوري."),
         "en": ("Leaning lighting pole", "A lighting pole is leaning after a car hit it and needs to be secured immediately.")},
    ],
    "water_leakage": [
        {"ar": ("تسريب مياه من ماسورة رئيسية", "تسريب مياه غزير من ماسورة رئيسية يغرق الشارع ويتسبب في تلف الأسفلت."),
         "en": ("Water leaking from a main pipe", "Heavy leakage from a main pipe is flooding the street and damaging the asphalt.")},
        {"ar": ("تسرب مياه الصرف الصحي في الحارة", "تسرب مياه الصرف الصحي في الحارة وانتشار الروائح مع تجمع المياه الراكدة."),
         "en": ("Sewage leaking in the alley", "Sewage is leaking in the alley with strong smells and standing water.")},
        {"ar": ("كسر في خط المياه أمام المسجد", "كسر في خط المياه أمام المسجد أدى إلى انقطاع المياه عن عدة منازل."),
         "en": ("Burst water line in front of the mosque", "A burst water line in front of the mosque cut water to several homes.")},
        {"ar": ("مياه راكدة بسبب تسريب مستمر", "مياه راكدة بسبب تسريب مستمر منذ أسبوع مع تكاثر البعوض."),
         "en": ("Standing water from a continuous leak", "Standing water from a leak that has continued for a week, with mosquitoes breeding.")},
    ],
    "sidewalk_damage": [
        {"ar": ("بلاط الرصيف مكسور", "بلاط الرصيف مكسور ومرتفع ويسبب إصابات للمشاة وكبار السن."),
         "en": ("Broken pavement tiles", "Pavement tiles are broken and raised, causing injuries to pedestrians and older people.")},
        {"ar": ("رصيف متهالك أمام المستشفى", "الرصيف أمام المستشفى متهالك وغير ممهد ويصعب استخدامه بالكراسي المتحركة."),
         "en": ("Worn-out sidewalk in front of the hospital", "The sidewalk in front of the hospital is worn and uneven, unusable with wheelchairs.")},
        {"ar": ("أحواض الرصيف مرتفعة وغير آمنة", "أحواض الرصيف مرتفعة بشكل غير آمن وتسبب تعثر المشاة ليلاً."),
         "en": ("Raised, unsafe kerbs", "The kerbs are raised to an unsafe height and trip pedestrians at night.")},
        {"ar": ("رصيف مغطى بالرمال والمخلفات", "الرصيف مغطى بالرمال والمخلفات ولا يوجد مسار آمن للمشاة."),
         "en": ("Sidewalk covered in sand and debris", "The sidewalk is covered in sand and debris with no safe path for pedestrians.")},
    ],
    "other": [
        {"ar": ("مقاعد الحديقة العامة مكسورة", "مقاعد الحديقة العامة مكسورة وغير صالحة للاستخدام وتحتاج صيانة."),
         "en": ("Broken benches in the public garden", "Public garden benches are broken and unusable, they need maintenance.")},
        {"ar": ("كتابة على الجدران وتشويه للمنظر", "كتابة على جدران المباني العامة وتشويه للمنظر العام في الشارع الرئيسي."),
         "en": ("Graffiti on public walls", "Graffiti on public building walls is spoiling the main street.")},
        {"ar": ("سور متهالك حول أرض فضاء", "سور متهالك حول أرض فضاء يمثل خطراً على الأطفال الذين يلعبون بجواره."),
         "en": ("Collapsing fence around an empty lot", "A collapsing fence around an empty lot is a danger to children playing nearby.")},
        {"ar": ("صنابير مياه عامة تالفة", "صنابير المياه العامة تالفة وتتسبب في إهدار المياه بشكل مستمر."),
         "en": ("Damaged public water taps", "Public water taps are damaged and continuously wasting water.")},
    ],
}

HOTSPOTS = [
    {"name": "Minya City Center", "lat": 28.0997, "lon": 30.7525, "category": "road_damage", "count": 18},
    {"name": "Shalaby", "lat": 28.1080, "lon": 30.7420, "category": "waste_accumulation", "count": 14},
    {"name": "Al-Hussainiya", "lat": 28.0930, "lon": 30.7610, "category": "water_leakage", "count": 11},
    {"name": "Nile Corniche", "lat": 28.1060, "lon": 30.7345, "category": "street_lighting", "count": 10},
    {"name": "New Minya", "lat": 28.0870, "lon": 30.8030, "category": "sidewalk_damage", "count": 9},
]

DEMO_LOCATION = {"lat": 28.1006, "lon": 30.7531, "district": "Minya City Center"}
