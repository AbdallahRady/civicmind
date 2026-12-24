import { useI18n } from '../../lib/i18n'

export default function HowItWorks() {
  const { t, lang } = useI18n()
  const ar = lang === 'ar'
  const blocks = [
    {
      title: ar ? '1. الإبلاغ' : '1. Reporting',
      body: ar
        ? 'يسجل المواطن بلاغاً بعنوان ووصف وفئة وصورة وموقع محدد على الخريطة. تُتحقق الصورة من نوعها وحجمها وتُعاد معالجتها لإزالة بيانات EXIF قبل حفظها.'
        : 'A citizen submits a title, description, category, photo and an exact map pin. The image is validated by magic bytes and size, then re-encoded to strip EXIF before storage.',
    },
    {
      title: ar ? '2. خط أنابيب الذكاء الاصطناعي' : '2. The AI pipeline',
      body: ar
        ? 'يعمل في الخلفية عبر طابور مهام: تصنيف الصورة بـ CLIP، توليد تمثيل نصي متعدد اللغات، البحث عن بلاغات مشابهة، ثم حساب الأولوية. لا يعيق أي منها استجابة الواجهة.'
        : 'A background queue classifies the photo with CLIP, builds a multilingual text embedding, searches for similar reports, then scores priority. None of it blocks the API.',
    },
    {
      title: ar ? '3. المراجعة البشرية' : '3. Human review',
      body: ar
        ? 'يرى المراجع توقع النموذج مع درجاته، ويصحح الفئة إن أخطأ النموذج، ويؤكد أو يرفض كل اقتراح تكرار، ثم يؤكد البلاغ أو يرفضه مع ملاحظات.'
        : 'Reviewers see the model prediction with its full score distribution, correct the category when the model is wrong, accept or reject each duplicate suggestion, then verify or reject the report with notes.',
    },
    {
      title: ar ? '4. التحليل والقرار' : '4. Analysis and decisions',
      body: ar
        ? 'تجمع الخريطة البلاغات مكانياً بـ DBSCAN، وتعرض لوحات التحليلات الاتجاهات والأحياء والفئات، ويجيب المحلل على الأسئلة من قاعدة البيانات مباشرة مع إظهار الاستعلام المستخدم.'
        : 'The map clusters reports with DBSCAN, dashboards show trends, districts and categories, and the analyst answers questions directly from the database while showing the query it ran.',
    },
  ]
  return (
    <div className="max-w-4xl mx-auto px-4 py-14">
      <h1 className="text-3xl font-bold text-ink">{t('how_title')}</h1>
      <div className="mt-8 space-y-4">
        {blocks.map((block) => (
          <div key={block.title} className="card p-5">
            <h2 className="font-semibold text-ink">{block.title}</h2>
            <p className="mt-2 text-sm text-muted leading-relaxed">{block.body}</p>
          </div>
        ))}
      </div>
      <div className="card p-5 mt-6 bg-surface">
        <h2 className="font-semibold text-ink">{ar ? 'درجة الأولوية' : 'How priority is calculated'}</h2>
        <p className="mt-2 text-sm text-muted">
          {ar
            ? 'الأولوية = 0.35 × الخطورة + 0.25 × التكرار + 0.20 × المساحة المتأثرة + 0.20 × الحداثة. كل عامل يُطبّع بين 0 و1، والأوزان قابلة للتعديل من إعدادات الإدارة، ويظهر تفصيل المساهمة لكل بلاغ.'
            : 'Priority = 0.35 × severity + 0.25 × frequency + 0.20 × affected area + 0.20 × recency. Every component is normalised to 0–1, the weights are editable in admin settings, and each report shows its full contribution breakdown.'}
        </p>
      </div>
    </div>
  )
}
