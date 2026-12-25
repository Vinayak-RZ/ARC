# Notes on similar products

Checked in December 2026. These notes come from public product pages, documentation, papers and search results. We did not test the products hands-on. Prices and features change, so check the linked page before relying on one. "What Arc can learn" is our opinion.

## Short answer

We found no product that combines everything Arc does: worked problems with checked or unchecked labels, studios for several subjects, a revision map, and an assistant that works on the same circuit. We may have missed small or new projects.

MATLAB and Simulink come closest. Several other tools do one part of the job better than Arc.

## Engineering software

### MATLAB and Simulink

- The basic version of MATLAB Online is free for [20 hours a month](https://www.mathworks.com/products/matlab-online/matlab-online-versions.html).
- The student suite for India is listed at [USD 49 a year before tax](https://in.mathworks.com/store/products/student/new).
- MathWorks lists [short introductory courses](https://github.com/mathworks/awesome-matlab-students), including circuit simulation, control design and signal processing.
- Its [Simulink toolkit for AI agents](https://blogs.mathworks.com/simulink/2026/04/17/simulink-agentic-toolkit/) has tools to read and edit models after the user shares a session.

**What Arc can learn:** offer a short path in each studio that ends in one finished, checked result. Make connecting an assistant a clear step with a visible confirmation. Arc should not claim that agent access to a model is unique.

### LTspice

- Analog Devices offers it as a [free simulator with schematic capture and a waveform viewer](https://www.analog.com/en/resources/design-tools-and-calculators/ltspice-simulator.html).

**What Arc can learn:** work well with established simulators instead of trying to replace them.

## Circuit simulators in the browser

### Falstad circuit simulator

- It opens on a [simple animated LRC circuit](https://www.falstad.com/circuit/directions.html).
- Its [example index](https://www.falstad.com/circuit/e-index.html) covers topics from basic circuits to op-amps, transistors and logic.

**What Arc can learn:** show something running at once. Home could open with a small live circuit and one control to drag.

### CircuPilot

- It turns [text, a photo or a sketch into a circuit](https://circupilot.com/) and says it simulates with ngspice. Guests can use it free, within a daily limit.
- Its [home page](https://circupilot.com/) has example prompts that open the app.
- The same page cites its own paper, which reports that [about one in ten AI-generated circuits simulated without a warning while wired wrongly](https://circupilot.com/). We did not check that figure.

**What Arc can learn:** give new users ready-made first prompts. A solver can correctly solve the wrong circuit, so say whether the check covered the arithmetic, the wiring or both.

### EveryCircuit

- The free version allows [up to 5 components in your own circuits](https://everycircuit.com/), and a [monthly plan is listed at $5](https://everycircuit.com/).

**What Arc can learn:** Arc has no paid tier, so say early that it is free and open source.

### CircuitLab

- The editor can be [tried without an account](https://www.circuitlab.com/docs/faq/).
- The student edition depends on a [school licence](https://www.circuitlab.com/accounts/upgrade/academic/).

**What Arc can learn:** let people try something before any setup.

### Wokwi

- It simulates [boards such as Arduino, ESP32 and Pi Pico](https://wokwi.com/), with starter projects for each.
- [Public projects are free](https://wokwi.com/pricing); private ones need a paid plan.
- It has an [experimental MCP server](https://docs.wokwi.com/wokwi-ci/mcp-support) for AI agents.

**What Arc can learn:** offer starters named after common labs, such as an RC filter, a rectifier, an op-amp and a sequence detector.

### CircuitVerse

- It is an [open-source digital logic simulator](https://github.com/CircuitVerse/CircuitVerse) under the MIT licence.
- It has [shared example projects](https://circuitverse.org/examples) and an [interactive book](https://learn.circuitverse.org/).

**What Arc can learn:** a gallery of shared work helps beginners. Lessons should link straight to a circuit the reader can change.

## Tutors and exam preparation

### ChatGPT study mode

- It guides students with [questions and knowledge checks](https://openai.com/index/chatgpt-study-mode/), and the launch post includes the free plan.
- OpenAI's help page says it [can make mistakes and important information should be checked](https://help.openai.com/en/articles/11780217-chatgpt-study-mode-faq).

**What Arc can learn:** ask the student to predict before showing an answer. Arc's checked and unchecked labels are a useful addition to this kind of tutoring.

### GATE preparation

- NPTEL's [GATE portal](https://gate.nptel.ac.in/) has lectures matched to the syllabus, past-paper solutions and mock tests.
- Physics Wallah lists [live and recorded lessons and over 1,550 practice questions](https://www.pw.live/gate/electrical/batches) for electrical engineering. Prices vary by batch and offer.

**What Arc can learn:** timed practice and teachers matter for exams, and Arc is not a replacement. It can help students understand a topic and check their working.

## Research and open-source projects

- [AITEE](https://arxiv.org/html/2505.21582v1) is a research tutor that uses circuit simulation and guiding questions. **Lesson:** hints can teach more than a full solution shown at once.
- [HALO](https://www.mdpi.com/2073-431X/15/10/647) is a proof-of-concept circuit tutor that can run local models. Its authors ran a blind study with 135 students. **Lesson:** test Arc with real students and publish the results.
- [spicebridge](https://github.com/clanker-lover/spicebridge) gives AI assistants access to ngspice, including Monte Carlo runs. **Lesson:** component tolerances would suit a future circuit exercise.
- [ElectroLearn](https://github.com/jb-s01/learn_electrical_n_robotics) is an early project with 36 core lessons, a simulator and an optional local AI tutor. **Lesson:** lessons should work fully without an assistant.

## Where Arc should improve first

1. **Easier start.** Arc needs Python and a terminal, while many tools above open in a browser.
2. **A live first screen.** Let a visitor change a circuit within seconds.
3. **Clear checks.** Explain what was checked and what was not.
4. **Starters and short paths.** Give each studio a beginning and an end.
5. **Photo input.** Reading a full handwritten page is on Arc's own cannot-do list.

## Not confirmed

- Current prices for [Flux](https://www.flux.ai/p/pricing), [Multisim](https://ni.com/multisim), [Brilliant](https://brilliant.org/help/pricing-and-plans/) and [Chegg](https://www.chegg.com/study).
- Current features of [Tinkercad Circuits](https://www.tinkercad.com/circuits) and [Schemy](https://schemy.net/), because their pages did not load for us.
- Whether MATLAB's student suite includes its AI assistant.
