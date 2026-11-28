import express from 'express';
import OpenAI from 'openai';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '20kb' }));
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false }));
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir, { index: false, dotfiles: 'ignore', maxAge: '1h' }));

const client = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
app.get('/api/status', (_req, res) => res.json({ ready: Boolean(client) }));
app.post('/api/tutor', async (req, res) => {
  try {
    if (!client) return res.status(503).json({ error: 'المساعد غير متصل بعد. أضف مفتاح API إلى إعدادات الخادم أولًا.' });
    const { grade, subject, lesson, message, history = [], language = 'ar' } = req.body || {};
    if (![grade, subject, lesson, message].every(v => typeof v === 'string' && v.trim()) || message.length > 1800) {
      return res.status(400).json({ error: 'اكتب سؤالك وحدد الصف والمادة والدرس.' });
    }
    const safeHistory = Array.isArray(history) ? history.slice(-8).filter(x => x && ['user','assistant'].includes(x.role) && typeof x.content === 'string').map(x => ({ role: x.role, content: x.content.slice(0, 1200) })) : [];
    const instructions = `أنت مساعد تعليمي لطلاب المدارس في مصر. اشرح بلغة ${language === 'en' ? 'English' : 'Arabic Egyptian/simple Modern Standard Arabic'} مناسبة لعمر الطالب. سياق الطالب: ${grade}، المادة: ${subject}، الدرس: ${lesson}. ابدأ بالفكرة الأساسية ثم اشرح تدريجيًا بأمثلة بسيطة. لا تدّعِ أن المحتوى مطابق حرفيًا لكتاب الوزارة إذا لم يقدّم الطالب نص الكتاب. إذا كان السؤال خارج الدرس فوضّح ذلك بلطف. شجّع الطالب على التفكير، ويمكنك إعطاء تلميح قبل الحل. لا تطلب بيانات شخصية، ولا تقدم محتوى غير مناسب للأطفال. اجعل الإجابة واضحة ومختصرة، واستخدم خطوات مرقمة عند الحاجة.`;
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-5-mini',
      instructions,
      input: [...safeHistory, { role: 'user', content: message.trim() }],
      max_output_tokens: 650
    });
    res.json({ reply: response.output_text || 'لم أتمكن من تكوين إجابة. جرّب صياغة السؤال بطريقة أخرى.' });
  } catch (error) {
    console.error('Tutor API error:', error?.message || error);
    res.status(500).json({ error: 'حصلت مشكلة مؤقتة أثناء الرد. حاول مرة أخرى بعد قليل.' });
  }
});
app.post('/api/quiz', async (req, res) => {
  try {
    if (!client) return res.status(503).json({ error: 'الاختبارات الذكية تحتاج إعداد مفتاح API على الخادم.' });
    const { grade, subject, lesson, level = 'medium', questionCount = 5, language = 'ar' } = req.body || {};
    if (![grade, subject, lesson].every(v => typeof v === 'string' && v.trim()) || lesson.length > 500 || !['easy','medium','hard'].includes(level)) {
      return res.status(400).json({ error: 'حدد الصف والمادة والدرس ومستوى الصعوبة.' });
    }
    const count = Math.max(3, Math.min(10, Number(questionCount) || 5));
    const levelText = level === 'easy' ? 'مباشرة لكنها مناسبة للصف وليست طفولية' : level === 'medium' ? 'تطبيق وفهم وربط بين الأفكار' : 'استنتاج وتحليل وتطبيق متعدد الخطوات دون الخروج عن مستوى الصف';
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-5-mini',
      instructions: `Create an educational quiz for ${grade} in ${subject}, covering only this lesson: ${lesson}. Difficulty: ${levelText}. Do not use content from other grades or unrelated general questions. If the lesson title is not enough to identify detailed content, write safe, direct conceptual questions tied only to the title and do not claim they come verbatim from an official textbook. Create exactly ${count} multiple-choice questions with four options, one correct answer, a clear explanation, and a skill/topic label. The required language for every question, option, explanation, and topic is ${language === 'en' ? 'English' : 'Arabic'}. Make questions varied. Output JSON only: {"questions":[{"question":"...","options":["...","...","...","..."],"answerIndex":0,"explanation":"...","topic":"..."}]}.`,
      input: 'أنشئ الاختبار الآن.',
      text: { format: { type: 'json_object' } },
      max_output_tokens: 3500
    });
    const parsed = JSON.parse(response.output_text || '{}');
    const questions = Array.isArray(parsed.questions) ? parsed.questions.filter(q => q && typeof q.question === 'string' && Array.isArray(q.options) && q.options.length === 4 && Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < 4 && typeof q.explanation === 'string') : [];
    if (questions.length < 3) return res.status(502).json({ error: 'لم يتم إنشاء اختبار كافٍ. حاول مرة أخرى.' });
    res.json({ questions });
  } catch (error) {
    console.error('Smart quiz error:', error?.message || error);
    res.status(500).json({ error: 'تعذر إنشاء الاختبار حاليًا. حاول مرة أخرى.' });
  }
});


app.post('/api/exam', async (req, res) => {
  try {
    if (!client) {
      return res.status(503).json({
        error: 'مولّد الامتحانات يحتاج إعداد مفتاح API على الخادم.'
      });
    }

    const {
      grade, year, term, examType, subject, scope,
      questionCount = 12,
      language = 'ar'
    } = req.body || {};

    if (
      ![grade, year, term, examType, subject, scope]
        .every(v => typeof v === 'string' && v.trim()) ||
      scope.length > 3000 ||
      !['october', 'november', 'midyear'].includes(examType)
    ) {
      return res.status(400).json({
        error: 'بيانات الامتحان غير مكتملة أو غير صحيحة.'
      });
    }

    const count = Math.max(8, Math.min(18, Number(questionCount) || 12));

    const examNames = {
      october: 'امتحان شهر أكتوبر',
      november: 'امتحان شهر نوفمبر',
      midyear: 'امتحان نصف العام'
    };

    const examName = examNames[examType];

    const instructions = `
أنت خبير في إعداد امتحانات تدريبية للمناهج المصرية.

بيانات الامتحان:
الصف: ${grade}
العام الدراسي: ${year}
الترم: ${term}
نوع الامتحان: ${examName}
المادة: ${subject}
نطاق الدروس: ${scope}

ابدأ باستخدام أداة البحث على الإنترنت.
ابحث عن مصادر تعليمية مرتبطة بمنهج مصر والصف والمادة والدروس المحددة.
أعط الأولوية للمصادر التعليمية الرسمية والمعروفة.

استخدم المعلومات التي عثرت عليها لبناء امتحان تدريبي أصلي.
لا تنسخ الأسئلة حرفيًا من المواقع.
لا تدّع أن الامتحان رسمي أو صادر عن الوزارة.
لا تستخدم معلومات خارج نطاق الدروس المحدد.
لا تفترض أن الصف هو الثاني الإعدادي؛ التزم بالصف المحدد أعلاه.

اجعل الأسئلة مناسبة لمستوى الصف، ومتنوعة بين الفهم والتطبيق والاستنتاج.
اجعل مستوى الصعوبة متدرجًا.
اكتب جميع الأسئلة والاختيارات والشروح باللغة:
${language === 'en' ? 'English' : 'Arabic'}.

أنشئ ${count} سؤالًا بالضبط.
كل سؤال يجب أن يحتوي على أربعة اختيارات وإجابة واحدة صحيحة وشرح مختصر واسم المهارة.

إذا لم تجد مصادر مناسبة، لا تخترع روابط أو تدّع أنك بحثت في مصادر لم تستخدمها.

أخرج JSON فقط بالشكل التالي:
{
  "questions": [
    {
      "question": "...",
      "options": ["...", "...", "...", "..."],
      "answerIndex": 0,
      "explanation": "...",
      "topic": "..."
    }
  ]
}
`;

    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-5-mini',
      instructions,
      tools: [
        {
          type: 'web_search',
          search_context_size: 'medium'
        }
      ],
      tool_choice: 'required',
      input: 'ابحث في المصادر المناسبة ثم أنشئ الامتحان المطلوب.',
      text: {
        format: { type: 'json_object' }
      },
      max_output_tokens: 6000
    });

    let parsed;

    try {
      parsed = JSON.parse(response.output_text || '{}');
    } catch {
      throw new Error('تعذر قراءة تنسيق الامتحان الناتج.');
    }

    const questions = Array.isArray(parsed.questions)
      ? parsed.questions.filter(q =>
          q &&
          typeof q.question === 'string' &&
          Array.isArray(q.options) &&
          q.options.length === 4 &&
          q.options.every(x => typeof x === 'string') &&
          Number.isInteger(q.answerIndex) &&
          q.answerIndex >= 0 &&
          q.answerIndex < 4 &&
          typeof q.explanation === 'string' &&
          typeof q.topic === 'string'
        )
      : [];

    if (questions.length < 6) {
      return res.status(502).json({
        error: 'لم نتمكن من إنشاء أسئلة كافية من المصادر. جرّب توسيع نطاق الدروس.'
      });
    }

    const citationItems = (response.output || [])
      .filter(item => item.type === 'message')
      .flatMap(item => item.content || [])
      .flatMap(part => part.annotations || []);

    const sources = citationItems
      .filter(x =>
        x.type === 'url_citation' &&
        typeof x.url === 'string' &&
        /^https:\/\//i.test(x.url)
      )
      .map(x => ({
        title: String(x.title || 'مصدر تعليمي').slice(0, 180),
        url: x.url
      }))
      .filter((x, i, arr) =>
        arr.findIndex(y => y.url === x.url) === i
      )
      .slice(0, 8);

    if (!sources.length) {
      return res.status(502).json({
        error: 'تم إنشاء الأسئلة لكن لم تصلنا روابط مصادر قابلة للتحقق. حاول مرة أخرى.'
      });
    }

    res.json({ questions, sources });

  } catch (error) {
    console.error('Exam generation error:', error?.message || error);

    res.status(500).json({
      error: 'حدث خطأ أثناء البحث أو إنشاء الامتحان. تحقق من إعدادات API وحاول مرة أخرى.'
    });
  }
});


app.post('/api/review', async (req, res) => {
  try {
    if (!client) return res.status(503).json({ error: 'المراجعة الذكية تحتاج إعداد مفتاح API على الخادم.' });
    const { grade, subject, examType, questions = [], language = 'ar' } = req.body || {};
    if (typeof grade !== 'string' || typeof subject !== 'string' || !Array.isArray(questions) || questions.length > 18) {
      return res.status(400).json({ error: 'بيانات المراجعة غير صحيحة.' });
    }
    if (!questions.length) return res.json({ review: 'أحسنت! لم تسجل أي أخطاء في هذا الامتحان. جرّب مستوى أصعب للتأكد من ثبات فهمك.' });
    const compact = questions.map((q, i) => ({ number: i + 1, question: String(q.question || '').slice(0, 500), studentAnswer: String(q.studentAnswer || '').slice(0, 200), correctAnswer: String(q.correctAnswer || '').slice(0, 200), explanation: String(q.explanation || '').slice(0, 500), topic: String(q.topic || '').slice(0, 100) }));
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-5-mini',
      instructions: `أنت معلم علاجي لطالب في ${grade} بمادة ${subject}. أعد مراجعة شخصية باللغة ${language === 'en' ? 'الإنجليزية' : 'العربية البسيطة'} بناءً على الأخطاء التالية في ${examType}. لكل خطأ: اذكر الفكرة التي لم تثبت، واشرحها من البداية ببساطة، ثم مثالًا محلولًا مختلفًا، ثم سؤال تدريب صغير مع إجابته في نهاية المراجعة. اجمع الأخطاء المتشابهة تحت عنوان مهارة واحدة، وأنهِ بخطة مراجعة قصيرة من 3 خطوات. لا توبخ الطالب ولا تفترض أن الخطأ يعني ضعفًا عامًا. لا تضف موضوعات خارج الأسئلة المقدمة. اجعل المراجعة واضحة ومناسبة لعمر الطالب.`,
      input: JSON.stringify(compact),
      max_output_tokens: 1800
    });
    res.json({ review: response.output_text || 'أعد مراجعة الشرح الموجود تحت كل سؤال وحاول مرة أخرى.' });
  } catch (error) {
    console.error('Exam review error:', error?.message || error);
    res.status(500).json({ error: 'تعذر إعداد المراجعة الذكية حاليًا.' });
  }
});

app.get('*', (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));

// Vercel imports this Express app as a serverless function. Locally, start a normal HTTP server.
if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`INNOVATE HUB running on http://localhost:${PORT}`));
}

export default app;
