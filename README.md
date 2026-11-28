# INNOVATE HUB — AI School Platform

منصة تعليمية ثنائية اللغة (العربية والإنجليزية) للصفوف من أولى ابتدائي حتى تالتة إعدادي. تتضمن مخطط مذاكرة، مناهج وصفوف منفصلة، اختبارات ذكية، مساعدًا تعليميًا، وقاعة امتحانات تدريبية للصف الثاني الإعدادي.

## وظائف الذكاء الاصطناعي

- `/api/tutor`: مساعد يشرح الدرس ويجيب عن أسئلة الطالب في سياق الصف والمادة والدرس.
- `/api/quiz`: ينشئ اختبارًا جديدًا حسب الصف والدرس ومستوى الصعوبة.
- `/api/exam`: ينشئ ورقة امتحان تدريبية حسب نوع الامتحان والمادة ونطاق الدروس.
- `/api/review`: يجهز مراجعة علاجية للأخطاء بعد تسليم ورقة الإجابة.
- `/api/status`: يوضح هل مفتاح API مضبوط على الخادم، دون كشف المفتاح.

ورقة الامتحان تشمل مؤقتًا، اختيار إجابة لكل سؤال، تسليمًا يدويًا أو تلقائيًا عند انتهاء الوقت، تصحيحًا ودرجة ومراجعة لكل سؤال. الامتحانات المطابقة لنطاق المنهج في هذه النسخة مفعلة حاليًا للصف الثاني الإعدادي فقط؛ باقي الصفوف لها محتوى تعليمي واختبارات الدروس وفق البيانات الموجودة في المشروع.

## النشر على Vercel

1. ارفع محتويات هذا المجلد إلى جذر مستودع GitHub الخاص بالمشروع، مع الحفاظ على مجلد `public` وملف `server.js` و`package.json`.
2. في Vercel اختر **Add New → Project** ثم اربط مستودع GitHub.
3. اجعل **Root Directory** هو جذر المشروع. اختر **Other** إذا طُلب Framework Preset، واترك Build Command وOutput Directory فارغين، واترك Install Command تلقائيًا.
4. من **Environment Variables** أضف:
   - Key: `OPENAI_API_KEY`
   - Value: مفتاح OpenAI API الخاص بك (أدخله في لوحة Vercel فقط، ولا ترسله في المحادثات ولا تضعه في ملفات الموقع أو GitHub).
   - اختياري: `OPENAI_MODEL` = `gpt-5-mini`
5. اضغط Deploy. بعد نجاح النشر افتح رابط HTTPS الذي يعطيه Vercel.
6. بعد أي تغيير في Environment Variables، أعد نشر المشروع (Redeploy) حتى تستخدمه النسخة المنشورة.

**مهم:** لا ترفع ملف `.env` إلى GitHub. ملف `.env.example` مجرد نموذج ولا يحتوي على مفتاح فعلي. استخدام OpenAI API قد يترتب عليه رسوم منفصلة عن اشتراك ChatGPT؛ اطلب مساعدة ولي أمرك لمراجعة الحساب والفوترة قبل التفعيل.

## التشغيل محليًا

- يتطلب Node.js 20 أو أحدث.
- نفّذ `npm install` ثم اضبط `OPENAI_API_KEY` في ملف `.env` محلي غير مرفوع إلى GitHub.
- شغّل `npm start` وافتح `http://localhost:3000`.

## ملاحظة عن المنهج

عناوين الدروس ونطاقات الامتحانات بيانات تعليمية أولية قابلة للمراجعة، وليست اعتمادًا رسميًا من وزارة التربية والتعليم أو ضمانًا للتطابق الحرفي مع آخر تحديثات الكتاب. راجع نطاق الامتحان مع معلمك، خصوصًا ما تم تدريسه فعليًا في المدرسة. نماذج الامتحانات تدريبية وليست امتحانات رسمية.

## Web-researched practice exams
The exam endpoint now requires an online web-search step before generating a practice paper. It prioritizes Egyptian Ministry of Education and established educational sources, creates newly worded questions limited to the scope selected in the exam page, and displays source links returned by the search citations. This does not make the paper an official Ministry exam, and it may refuse to generate a paper if it cannot find enough relevant material.

Web search and model responses use the OpenAI API and may incur API charges. Keep `OPENAI_API_KEY` only in Vercel Project Settings → Environment Variables; never place it in browser files or commit it to GitHub.

