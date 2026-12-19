# Revision graph: course material intake

**Role:** What course material exists for the revision graph ([`REVISION_GRAPH_PLAN.md`](REVISION_GRAPH_PLAN.md), issue [#86](https://github.com/Vinayak-RZ/ARC/issues/86)), what is missing, and what to ask for next. This is an overview only. Nothing was read in depth and nothing here is course content.
**Date:** 2026-12-19

## Sources surveyed

| Source | Size | How it was read |
|---|---|---|
| `D:\Downloads\EE sem 5.zip` (also release asset `EE.sem.5.zip`) | 383 MB, 174 files | File list only |
| `D:\Downloads\sem3.zip` (also release asset `sem3.zip`) | 605 MB, 181 files | File list only |
| Release `v1.0.0` ("EE28"), asset `SEM.1.zip` | 1.56 GB, 301 entries | Remote file list via HTTP range requests. Not downloaded. |
| Release `v1.0.0`, asset `SEM.4.zip` | 1.33 GB, 176 entries | Remote file list via HTTP range requests. Not downloaded. |
| IIT Roorkee EE department site, [Programme Structures](https://iitr.ac.in/Departments/Electrical%20Engineering%20Department/Academics/Programmes%20Structures.html) | 4 PDFs, 3.2 MB | Downloaded, text extracted |

The release holds four zips: Sem 1, Sem 3, Sem 4, Sem 5. **There is no Sem 2 anywhere.**

## Coverage by semester (against `learn/curriculum.yaml`)

`Strong` means lecture notes or slides plus tutorials. `Thin` means a textbook or a few files. `None` means nothing found.

### Sem 1

| Course | Material | Cover |
|---|---|---|
| MAI-101 Mathematics-I | Thomas and Finney calculus text, 10 assignments, tutorials and solutions, mid-exam paper | Strong |
| PHI-101 Physics-I | `physics` folder, 66 files | Strong |
| ECE-101 Fundamentals of Electronics | Lecture slides L1 to L33 (diodes, FET, op-amps, filters, oscillators, Boolean functions, K-maps, combinational circuits), tutorials with solutions, Boylestad, Mano | Strong |
| EEC-101 Programming with C++ | Lectures, 8 labs, DSA cheat sheet | Strong |
| TMI-101, HSI-101 | `TMI` and `soft skills` folders | Not needed for the graph |

### Sem 2 (the gap that matters most)

| Course | Material | Cover |
|---|---|---|
| EEC-104 Signals and Systems | none | **None** |
| EEC-102 Basic Electrical Science | none | **None** |
| MAI-102 Mathematics-II | none | **None** |
| ECE-103 Digital Electronics | partly in Sem 1 `ece` (Boolean functions, K-maps, combinational circuits) | Thin |

Signals and Systems is where Laplace and Fourier are taught, and Control Systems depends on it. Without it the graph can still draw that edge, but the Laplace note could not be checked against how your course taught it.

### Sem 3

| Course | Material | Cover |
|---|---|---|
| EEC-201 Network Theory | Four textbooks (Alexander and Sadiku, Nilsson, Hayt, Van Valkenburg), mid-term and end-term papers with solutions, homework, magnetics tutorial, MATLAB primers | Strong |
| MSI-101 Management | Slides, sessions 1 to 5, syllabus, mid-term | Strong (not EE) |
| MSO-102 / OEC business models | Notes, quizzes, patents and IP notes | Strong (not EE) |
| HSS-206 social psychology | Texts, notes, syllabus image | Strong (not EE) |
| MAB-103 Numerical Methods | One assignment, filed inside the social psychology folder | Thin |
| CSE-101 Data Structures | One image (`dsa.png`) | Thin |
| ECC-201 Communication Systems | none | None |

### Sem 4

| Course | Material | Cover |
|---|---|---|
| EEC-204 Control Systems | Complete notes, mid-term notes, post-mid-term notes, Nise and Khalil texts, 9 tutorials, 6 questions, 3 practicals | Strong |
| EEC-206 Electrical Machines | Transformer and synchronous notes, Bimbhra, Theraja, a machines book, practical file | Strong |
| EEC-208 Power Systems-I | Notes, Nagrath and Kothari, transmission and distribution text, 5 tutorials with solutions, practical | Strong |
| EEC-202 Measurements | Complete notes, 8 lab experiments, mid-term and end-term material | Strong |
| DAI-101 Data Science, medical humanities | `DAI`, `medical humanities` | Not needed for the graph |

### Sem 5

| Course | Material | Cover |
|---|---|---|
| EEC-301 Power Systems-II | Course slides, relay and fault lectures, Kundur, Nagrath and Kothari, protection lab manual, quiz | Strong |
| EEC-303 Power Electronics | Class notes, lectures, PWM and SPWM notes, lab manual, 20 tutorials with solutions | Strong |
| EEC-351 Fundamentals of AI/ML | Course slides, "Learning From Data", two assignments | Thin |
| EET-103 (Talent Enhancement) | Tutorials and quizzes | Thin |
| HSS-301, EEC-399, CSO-101 | Economics lectures, outreach forms, computer organisation slides | Not needed for the graph |

## Official course structure documents (IIT Roorkee EE site)

Saved locally in `docs/curriculum/intake/iitr/`. **Not committed**: they are the institute's documents, so the plan references the URLs instead.

| File | Source | Size | What it is |
|---|---|---|---|
| `UG_NEP_Structure.pdf` | `…/static/Academics/Structure/UG/UG_NEP_Structure.pdf` | 950 KB, 16 pages | The NEP structure: credits per year, and per semester the course code, title, category, credits, L/T/P and weights. This is what `curriculum.yaml` was built from. |
| `UG_structure_older.pdf` | `…/static/Academics/Structure/UG/5.pdf` | 217 KB, 6 pages | The earlier (pre-NEP) structure. |
| `UG_EE_Syllabus_mod_09oct22.pdf` | `…/static/Academics/Syllabus/UG/UG_EE_Syllabus_mod_09oct22.pdf` | 1.4 MB, 159 pages | Course-by-course syllabus with units and hours. **Pre-NEP codes (EEN-xxx).** |
| `Course_Weightage_Notification.pdf` | `…/static/Academics/Course_Weightage_Notification.pdf` | 640 KB | Flexibility in assessment weights. Not relevant to the graph. |

All sources are on `iitr.ac.in/Departments/Electrical Engineering Department/`. The prefix is `https://iitr.ac.in/Departments/Electrical%20Engineering%20Department`.

### Things to know about the syllabus PDF

- **It is the old syllabus.** It does not use the NEP codes (EEC-204 and so on). The department page links no NEP syllabus, so topic detail for the current codes has to come from your course notes.
- **It is still useful as a topic list.** Each course lists units, topics and contact hours. Likely matches, to be confirmed by you:

| NEP course | Old course in the syllabus PDF |
|---|---|
| EEC-201 Network Theory | EEN-102 Network Theory |
| EEC-204 Control Systems | EEN-211 Control Systems |
| EEC-206 Electrical Machines | EEN-201 Electrical Machines-I (and EEN-202 for synchronous and induction) |
| EEC-208 Power Systems-I | EEN-206 Power Transmission and Distribution |
| EEC-301 Power Systems-II | EEN-301 Power System Analysis and Control |
| EEC-303 Power Electronics | EEN-303 Power Electronics |
| EEC-202 Measurements | EEN-104 Electrical Measurements and Measuring Instruments |
| MAI-102 Mathematics-II | MAN-002 Mathematical Methods |

- **Prerequisites are official but sparse.** 76 courses have a "Pre-requisite" field. Most say "Nil" or name old codes (for example Control Systems lists EE-102). It can confirm some edges but cannot supply a graph.

## Gaps and what to ask for

1. **Sem 2 notes**, above all Signals and Systems (Laplace, Fourier, convolution) and Basic Electrical Science (this is the Laplace to Control chain you described). Even the lecture slides or a textbook chapter list is enough.
2. **Sem 3 Communication Systems** (ECC-201) if you want the Fourier to Modulation edge. Optional.
3. **Numerical Methods** (MAB-103), if numerical methods should appear in the graph. Optional.
4. A **topic list for each subject** in your own words is faster than reading slides: a line like "Control: modelling, transfer function, time response, stability (Routh), root locus, Bode, Nyquist". If you send those, I can draft edges from them directly.

## Suggested next step

I take the strong courses first: Sem 4 (Control, Machines, Power Systems-I, Measurements) and Sem 5 (Power Systems-II, Power Electronics), plus Sem 3 Network Theory and Sem 1 Mathematics and Electronics. For each I read the table of contents and unit headings only, write a topic outline into the plan's intake step, and you correct it. Sem 2 waits for your files.
