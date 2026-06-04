# Construct Canvas

local-first construct and operational-definition canvas for early research-methods planning.

![Construct Canvas demo](docs/demo.png)

## What it does

Construct Canvas turns a draft research question plus a small list of constructs into:

- an operational-definition table
- a predictor/control/outcome design map
- checklist gaps for missing measures, roles, sample notes, timing, and ethics/privacy notes
- validity prompts for methods discussion
- copyable Markdown and downloadable CSV

It is built for students, thesis writers, lab meetings, and methods courses that need to turn broad ideas into clearer study designs before collecting or analyzing data.

## Why it is useful

Many early research ideas fail because the construct, variable role, measurement rule, and sample boundary are mixed together in prose. This tool keeps those pieces separate on one screen, so a learner can quickly see whether the question is testable enough to discuss with a teacher, advisor, or project partner.

The default sample is example-only classroom-research material. It is not real course data and it does not imply a validated educational result.

## Why it may be worth starring

- No account, API key, network call, or AI dependency.
- Small static app that can be forked for a methods course or lab template.
- Exports clean Markdown for notes and CSV for review sheets.
- Avoids fake authority: it flags structure and prompts discussion, but does not invent citations, data, or conclusions.
- Designed around a recurring academic pain point: moving from vague constructs to observable variables.

## Demo flow

1. Open the app.
2. Edit the research question.
3. Enter one construct per line:

```text
construct | role | measure | expected direction | notes
```

4. Add sample, context, timeline, and ethics/privacy notes.
5. Copy the generated Markdown into a lab note, course worksheet, or advisor email.

## Example input

```text
error reflection quality | predictor | rubric score from weekly learning log | higher quality -> larger gain | coded from student-owned practice notes
prior quiz score | control | average score across the first two quizzes | adjusts baseline skill | numeric course artifact
transfer problem gain | outcome | posttest minus pretest on unfamiliar word problems | primary learning outcome | example score, not real course data
workshop attendance | control | count of optional problem-solving sessions attended | adjusts exposure | recorded weekly
```

## Running locally

```bash
npm test
npm run check
python3 -m http.server 5254 --bind 127.0.0.1
```

Then open `http://127.0.0.1:5254/`.

For browser smoke verification with local Chrome:

```bash
npm run verify:browser
```

## Boundaries

Construct Canvas is a planning aid. It does not replace a methods textbook, advisor review, ethics review, statistical consulting, or source reading. If your project involves human subjects, private records, sensitive data, or institutional review, use the proper review process.

The app never claims that a design is causally valid. It only checks whether the draft has enough visible structure for a better methods conversation.

## Inspiration

The project was inspired by public interest in small research and writing workflow tools, especially:

- [GitHub academic-writing topic](https://github.com/topics/academic-writing)
- [GitHub research topic](https://github.com/topics/research)
- [Show HN project feed](https://news.ycombinator.com/show)

Only the broad idea of lightweight academic workflow tooling was borrowed. The code, interface, examples, and wording here are original.

## Tech

- Static HTML/CSS/JavaScript
- No build step
- No dependencies
- MIT licensed
