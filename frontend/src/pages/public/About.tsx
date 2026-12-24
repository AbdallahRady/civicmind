import { useI18n } from '../../lib/i18n'

export default function About() {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  return (
    <div className="max-w-4xl mx-auto px-4 py-14">
      <h1 className="text-3xl font-bold text-ink">{t('about_title')}</h1>
      <p className="mt-4 text-muted leading-relaxed">
        {ar
          ? 'سِڤيك مند منصة ذكاء مدني ثنائية اللغة تساعد البلديات على تحويل بلاغات المواطنين المصوّرة إلى بيانات قابلة للتنفيذ. صُممت المنصة حول مبدأ واحد: لا رقم في لوحة التحكم إلا إذا كان قابلاً للتتبع إلى بلاغ حقيقي في قاعدة البيانات.'
          : 'CivicMind is a bilingual civic intelligence platform that helps municipalities turn photographed citizen reports into actionable data. It is built around one principle: no number appears on a dashboard unless it traces back to a real report in the database.'}
      </p>

      <h2 className="mt-10 text-xl font-semibold text-ink">{ar ? 'ما تفعله المنصة' : 'What the platform does'}</h2>
      <ul className="mt-3 space-y-2 text-sm text-muted list-disc ms-5">
        {(ar
          ? [
              'تصنيف صور البلاغات تلقائياً عبر نموذج CLIP متعدد الفئات دون تدريب مخصص.',
              'فهم نصي متعدد اللغات بحيث تُقارن البلاغات العربية والإنجليزية بشكل صحيح.',
              'اقتراح البلاغات المكررة بدمج المسافة والزمن والتشابه النصي والبصري — دون دمج تلقائي.',
              'تجميع مكاني DBSCAN لكشف بؤر المشكلات المتكررة.',
              'درجة أولوية قابلة للتفسير والضبط: الخطورة، التكرار، المساحة، الزمن.',
              'محلل بيانات يجيب بالعربية أو الإنجليزية من نتائج استعلامات حقيقية فقط.',
            ]
          : [
              'Zero-shot CLIP classification of report photos across six civic categories, no custom training.',
              'Multilingual text understanding so Arabic and English descriptions compare properly.',
              'Duplicate suggestions combining distance, time, text and image similarity — never an automatic merge.',
              'DBSCAN spatial clustering to surface recurring problem hotspots.',
              'An explainable, configurable priority score: severity, frequency, affected area and time.',
              'A data analyst that answers in Arabic or English strictly from real query results.',
            ]
        ).map((item) => <li key={item}>{item}</li>)}
      </ul>

      <h2 className="mt-10 text-xl font-semibold text-ink">{ar ? 'الخصوصية' : 'Privacy'}</h2>
      <p className="mt-3 text-sm text-muted leading-relaxed">
        {ar
          ? 'لا تُعرض بيانات تواصل المواطنين للعامة، ويُعرض الموقع الدقيق للمراجعين والإدارة فقط؛ أما الخريطة العامة فتعرض موقعاً تقريبياً ضمن نطاق محدد لحماية الخصوصية.'
          : 'Citizen contact details are never exposed publicly. Exact coordinates are visible to the report owner and to reviewers only; the public map shows an approximate location within a fixed radius.'}
      </p>

      <div className="card p-5 mt-10">
        <p className="text-sm text-muted">
          {ar ? 'المدينة التجريبية: المنيا، مصر. البيانات المعروضة مولدة لأغراض العرض وتحتوي بلاغات حقيقية البنية وبلاغات مكررة مقصودة لاختبار كشف التكرار والتجميع.' : 'Pilot city: Minya, Egypt. Demo data is generated for demonstration and includes realistic reports plus intentional near-duplicates so duplicate detection and clustering can be exercised.'}
        </p>
      </div>
    </div>
  )
}
