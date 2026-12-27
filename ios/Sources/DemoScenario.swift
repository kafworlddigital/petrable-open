import Foundation

/// Bundled, synthetic exercises. No client data, model calls or hosting required.
struct DemoScenario: Identifiable {
    let id: String
    let title: String
    let summary: String
    let icon: String
    let steps: [String]

    static let library: [DemoScenario] = [
        .init(id: "checkout", title: "Catch a regression", summary: "Reproduce a seeded discount bug and compare corrected behaviour.", icon: "cart", steps: [
            "Apply the 20% discount to a £100 basket.",
            "Confirm the seeded bug produces £60 instead of £80.",
            "Choose corrected behaviour and repeat the same check."
        ]),
        .init(id: "accessibility", title: "Check accessibility", summary: "Measure contrast and compare an unlabelled control with an accessible one.", icon: "accessibility", steps: [
            "Measure the sample text contrast.",
            "Enable the accessible variant and measure again.",
            "Inspect the control's accessible name; compare keyboard focus."
        ]),
        .init(id: "recovery", title: "Rehearse recovery", summary: "Exercise loading, a simulated failure and a successful retry without a live API.", icon: "arrow.clockwise", steps: [
            "Load the synthetic record with failure enabled.",
            "Confirm the error offers a retry and preserves the current screen.",
            "Disable the simulated failure, retry, then reset the session."
        ])
    ]

    var html: String {
        let body: String
        switch id {
        case "checkout":
            body = """
            <h1>Basket</h1><p>Training fixture · synthetic data</p>
            <section><strong>Field notebook</strong><p>£100.00 · 1 item</p></section>
            <label><input id="corrected" type="checkbox"> Use corrected behaviour</label>
            <button id="apply">Apply 20% discount</button><output id="result" aria-live="polite">Total: £100.00</output>
            <p id="explanation">The training bug applies the discount twice. This is a seeded example, not an AI-generated fix.</p>
            <script>
            document.getElementById('apply').onclick = () => {
              const corrected = document.getElementById('corrected').checked;
              document.getElementById('result').textContent = 'Total: £' + (corrected ? '80.00' : '60.00');
              (corrected ? console.info : console.warn)('Synthetic checkout exercised');
            };
            </script>
            """
        case "accessibility":
            body = """
            <h1>Readable by everyone</h1><p>Training fixture · contrast and accessible names</p>
            <label><input id="accessible" type="checkbox"> Use accessible variant</label>
            <section id="sample" style="background:#ffffff;color:#aaaaaa"><p>Next appointment: 10:30</p>
            <button id="icon" aria-label="">→</button></section>
            <button id="measure">Measure sample contrast</button><output id="result" aria-live="polite">Not measured</output>
            <p>4.5:1 is the target used here for normal-sized text. This exercise does not certify the whole app.</p>
            <script>
            const toggle = document.getElementById('accessible');
            toggle.onchange = () => {
              document.getElementById('sample').style.color = toggle.checked ? '#202020' : '#aaaaaa';
              document.getElementById('icon').setAttribute('aria-label', toggle.checked ? 'Open appointment details' : '');
            };
            document.getElementById('measure').onclick = () => {
              const channel = (toggle.checked ? 32 : 170) / 255;
              const luminance = channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
              const ratio = 1.05 / (luminance + 0.05);
              document.getElementById('result').textContent = ratio.toFixed(2) + ':1 · ' + (ratio >= 4.5 ? 'Sample text meets target' : 'Sample text below target');
              console.info('Synthetic contrast measured');
            };
            </script>
            """
        default:
            body = """
            <h1>Service recovery</h1><p>Training fixture · simulated API, no network request</p>
            <label><input id="failure" type="checkbox" checked> Simulate service failure</label>
            <button id="load">Load synthetic record</button><output id="result" aria-live="polite">Ready to start</output>
            <script>
            document.getElementById('load').onclick = async () => {
              const button = document.getElementById('load');
              const failure = document.getElementById('failure').checked;
              button.disabled = true;
              document.getElementById('result').textContent = 'Loading…';
              await new Promise(resolve => setTimeout(resolve, 500));
              document.getElementById('result').textContent = failure ? 'Simulated service unavailable. You can retry.' : 'Loaded: Sample record 001';
              button.textContent = failure ? 'Retry' : 'Load again';
              button.disabled = false;
              (failure ? console.error : console.info)('Synthetic recovery exercised');
            };
            </script>
            """
        }
        return """
        <!doctype html><html lang="en"><head><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
        <style>
        *{box-sizing:border-box}body{font:17px -apple-system,system-ui,sans-serif;line-height:1.5;background:#101827;color:#eef3fc;margin:0;padding:28px;max-width:640px;margin-inline:auto}
        h1{font-size:30px;line-height:1.15;margin:12px 0}p{color:#aabbd3}section{padding:20px;border:1px solid #35465e;border-radius:18px;margin:24px 0}
        label{display:block;margin:24px 0}input{width:20px;height:20px;vertical-align:middle;margin-right:8px}button{display:block;border:0;border-radius:12px;background:#8cc8ff;color:#102035;padding:14px 18px;font:600 16px -apple-system,system-ui,sans-serif;margin:20px 0;cursor:pointer}
        button:focus-visible,input:focus-visible{outline:3px solid #ffa94d;outline-offset:4px}button:disabled{opacity:.6}output{display:block;padding:20px;border-radius:14px;background:#1b2a40;font-size:20px;font-weight:600}
        #sample p{color:inherit}
        @media(max-height:560px){
          body{padding:16px 20px}
          h1{font-size:26px;margin:0 0 6px}p{margin:6px 0}
          section{padding:12px;margin:12px 0}section p{margin-bottom:0}
          label{display:flex;align-items:center;min-height:44px;margin:6px 0}
          button{margin:8px 0 12px}output{padding:12px}
        }
        </style></head><body>\(body)</body></html>
        """
    }
}

struct QATool: Identifiable {
    let id: String
    let title: String
    let purpose: String
    let status: String
    let url: URL

    static let library: [QATool] = [
        .init(id: "agent", title: "Firebase App Testing agent", purpose: "Plain-English Android tests and screen assertions.", status: "Preview · not connected", url: URL(string: "https://firebase.google.com/docs/app-distribution/android/app-testing-agent")!),
        .init(id: "devices", title: "Developer Device Platform", purpose: "Successor to Test Lab. Plan migration before 30 September 2027.", status: "Preview · not connected", url: URL(string: "https://firebase.google.com/docs/test-lab/migrate")!),
        .init(id: "espresso", title: "Espresso and accessibility", purpose: "Repeatable Android UI regression and accessibility checks.", status: "Documentation", url: URL(string: "https://developer.android.com/guide/topics/ui/accessibility/views/testing-views")!),
        .init(id: "perfetto", title: "Perfetto", purpose: "Trace Android and Chrome performance problems.", status: "Documentation", url: URL(string: "https://perfetto.dev/docs/")!),
        .init(id: "crashes", title: "Firebase Crashlytics", purpose: "Crash grouping and release stability evidence.", status: "Not connected", url: URL(string: "https://firebase.google.com/docs/crashlytics")!),
        .init(id: "lighthouse", title: "Lighthouse", purpose: "Web performance and accessibility audits.", status: "Documentation", url: URL(string: "https://developer.chrome.com/docs/lighthouse/overview")!)
    ]
}
