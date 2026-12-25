<div dir="rtl">

# سواق بيتعلم: الركنة

لعبة ركن 3D في المتصفح. العربية بتتعلم تركن لوحدها من الصفر بشبكة عصبية وخوارزمية جينية، وبتشوف بتفكر إزاي ودقة ركنتها كام في المية.

**الكاتب:** [Kamal Sroor](https://github.com/kamalsroor1)

![التدريب](docs/train.png)

## فيها إيه

- **8 مستويات:** ادخل عدل، بين عربيتين، لف وادخل، ركنة مايلة، الجراج، ادخل بضهرك، ركنة الصف، صف ضيق.
- **درّبه:** جيل من 80 عقل، كل واحد بيجرّب من 3 أماكن.
- **اتفرج عليه:** عربية واحدة بيسوقها العقل اللي اتدرب.
- **اركن إنت:** اركن بالأسهم جنب الـ AI وقارن الدقة والوقت.
- **دقة الركنة:** نسبة جسم العربية اللي فوق المكان المظبوط بالظبط، لايف.
- **طريقة التفكير:** الشبكة لايف، وتأثير كل حساس، وجملة بتشرح القرار.

![ركنة الصف](docs/play.png)

## التشغيل

افتح `index.html` في متصفح فيه WebGL. مفيش تثبيت ولا إنترنت.

## إزاي بيتعلم

1. **العقل:** 13 مدخل (8 حساسات، ومكان الركنة بالطول والعرض، والميل، والاتجاه، والسرعة) ثم 9 خلايا ثم قرارين (دركسيون وبدال).
2. **الدرجة:** على القرب من المكان والعدلة، ولو ركن فالأدق أحسن وبعده الأسرع.
3. **الامتحان:** 5 بدايات جديدة ولازم يركنهم كلهم. لو سقط بيذاكر الأماكن اللي غلط فيها.
4. النجاح في الامتحان مش معناه 100%، ممكن يغلط بعدها كل كام مرة.

## الملفات

| ملف | بيعمل إيه |
| --- | --- |
| `js/parking/lot.js` | المستويات والفيزيا والتقييم. عشان تضيف مستوى، زوّده هنا |
| `js/parking/scene.js` | رسم ساحة الركن |
| `js/parking/main.js` | تشغيل اللعبة والتدريب والحفظ |
| `js/parking/pretrained.js` | عقل جاهز لكل مستوى، متولد من `tools/train-park.js` |
| `js/brain.js` | الشبكة العصبية وتفسير القرار |
| `js/evolution.js` | التطور من جيل لجيل |
| `js/world3d.js` | أساس الـ 3D: إضاءة وكاميرا وموديل العربية |
| `js/panels.js` | لوحات الشبكة والحساسات والمنحنى |
| `js/track.js`، `js/car.js`، `js/colors.js` | أساسيات مشتركة مع لعبة السباق |

</div>

## Commands

```sh
node --test                  # tests
node tools/train-park.js 4   # retrain the ready-made brains
```

## English summary

A 3D browser game where a car learns to park from scratch using a small neural network (13-9-2) evolved by a genetic algorithm, across 8 levels. It shows live parking accuracy and explains each decision. Plain JavaScript, no build step, works offline. Written by Kamal Sroor.

## Credits

three.js r159 (MIT, `lib/three.LICENSE`). Fonts: Alexandria and Lalezar (SIL OFL, `assets/fonts`).
