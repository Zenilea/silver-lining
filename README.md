# Silver Lining

Silver Lining helps caregivers who have run out of activity ideas find new ones that fit the person they care for. It is a student prototype for an AP Psychology Alzheimer's Innovation Project.

Live app: https://zenilea.github.io/silver-lining/

A one-turn chat asks about the person you care for, then shows three compact idea rows only when you ask. Tap a row for materials, steps, stage adaptations, safety notes, and the source; like, dismiss, or save it from the detail sheet.

Try the fictional sample person, Walter, with a step-by-step walkthrough from Welcome or https://zenilea.github.io/silver-lining/?sample=1. Use Next, scroll at the bottom, or Skip; the sample is saved only when the walkthrough finishes or is skipped, and replacing a different saved profile requires confirmation first.

## Run locally

Serve the repository with any static server, then open the local address in a browser. For example:

```sh
python -m http.server 8765
```

On Windows, use `py -3 -m http.server 8765`. Open http://localhost:8765/. Alternatively, use `npx serve`. Opening the HTML directly as a file does not support JavaScript modules in many browsers.

The app uses plain HTML, CSS, and JavaScript ES modules. No build step, framework, runtime dependencies, external assets, or language model is required.

Turn on Smart mode in Profile for a one-time, optional download of Llama-3.2-1B (about 710 MB), which understands and replies to typed messages on this device while activity steps and safety notes stay unchanged.

## Smart mode model

Smart mode uses Llama 3.2 1B Instruct in MLC's 4-bit build, `Llama-3.2-1B-Instruct-q4f16_1-MLC` or `Llama-3.2-1B-Instruct-q4f32_1-MLC` on devices without 16-bit float shaders. WebLLM 0.2.89 runs it over WebGPU. The weights come from Hugging Face, the compiled model library from GitHub, and the WebLLM library from jsDelivr.

The files are kept in this site's browser Cache Storage in `webllm/model`, `webllm/wasm`, and `webllm/config`. Use **Remove download**, **Delete all my data**, or clear the site's browser data to remove them. Nothing typed is sent anywhere.

Built with Llama.

## Tests

With Node.js 18 or newer:

```sh
npm test
```

If PowerShell blocks `npm.ps1`, use `npm.cmd test`. Tests use Node's built-in runner and cover the matching engine, activity library, chat questions, and storage. No package installation is necessary.

## Privacy

Smart mode downloads its model once from Hugging Face, jsDelivr and GitHub.

Everything entered stays on the device. There are no accounts, analytics, tracking, or network requests carrying user data. The profile, likes, dislikes, saved activities, shown activity ids, typed activity requests, and feedback are saved in this browser's local storage under `silverlining.v1`. The real chat displays only the current turn; the fictional sample walkthrough builds a temporary transcript; the profile and typed requests persist. Feedback is saved locally and is not sent to the creators.

If storage is blocked or full, the app continues in memory and displays a notice. Data may be lost when the page closes. Profile → Delete all my data asks for confirmation and clears the app's storage key. Other websites' or apps' data is not removed. Delete your data after using a shared device.

## Disclaimer

Ideas only, not medical advice. A student prototype for an AP Psychology Alzheimer's Innovation Project. Choose activities that feel comfortable, stay nearby, and stop if an activity causes discomfort. For caregiver support, the Alzheimer's Foundation of America (AFA) Helpline is 866-232-8484.

## Sources and class presentations

- Alzheimer's Foundation of America. (2026). *Alzheimer's today: A caregiver resource guide for Alzheimer's & dementia-related illnesses.* *Alzheimer's Today, 21*(2).
- Alzheimer's Foundation of America. (n.d.). *Therapeutic activities for 3 main stages of Alzheimer's disease.* https://alzfdn.org/therapeutic-activities-for-3-main-stages-of-alzheimers-disease/
- Alzheimer's Association. (n.d.). *Activities.* https://www.alz.org/help-support/caregiving/daily-care/activities
- National Institute on Aging. (2024, July 8). *Adapting activities for people with Alzheimer's disease.* U.S. Department of Health and Human Services, National Institutes of Health. https://www.nia.nih.gov/health/alzheimers-caregiving/adapting-activities-people-alzheimers-disease
- Daly, L. (2026, November 19). *Alzheimer's Disease Project Kick-Off.* Alzheimer's Foundation of America.
- Gloeckner, S. (2026, December 1). *Alzheimer's and Dementia Care.* Peachtree Christian Health.
