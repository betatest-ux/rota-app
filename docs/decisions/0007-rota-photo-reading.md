# 7. Reading a rota from a photo

**Date:** 31 December 2026. **Status:** replaced by note 18. ML Kit sends usage figures to Google, so it is not used.

**Decision:** use Google's ML Kit text recognition through `@infinitered/react-native-mlkit-text-recognition` (5.0.1 when checked). Install it in Phase 9, not before.

**Why this one**
- It runs on the phone and includes its reading model in the Android app, so no rota picture is uploaded.
- It gives the position of each word. A rota is a table, so without positions a shift cannot be matched to a person and a day.
- `expo-text-extractor` (2.0.0) was rejected because it returns only the words.

**What was tested.** ML Kit 16.0.1 on an Android 11 emulator, with four made-up rotas of 6 people and 7 days. "Photo" means tilted, blurred, unevenly lit and compressed by software.

| Sample | Cells read exactly |
|---|---|
| Times such as 07:30-15:00, clean | 42 of 42 |
| Times, photo | 42 of 42 |
| Codes such as E, LD, WN, clean | 40 of 42 |
| Codes, photo | 39 of 42 |

**What this means for Phase 9**
- **SI, the sleep-in code, was misread most often**, sometimes as "S". A lost sleep-in changes hours and pay, so any code the user has not already matched to a shift must be shown as "not sure" and never guessed.
- Ask the user what each code means the first time, then remember it for that workplace.
- The user confirms every shift before it is saved.
- Neither library reads PDFs. A PDF page has to be turned into a picture first.

**Not tested:** real photos, handwriting, merged cells, coloured cells, the iPhone version, and PDFs. These samples are easier than real life, so do not quote the figures above as the app's accuracy. Phase 9 needs at least 5 real rota layouts, with names removed.
