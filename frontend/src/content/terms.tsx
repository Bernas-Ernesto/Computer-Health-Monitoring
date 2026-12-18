import type { ReactNode } from "react";

/** Bump this when the terms change: every user is asked to accept again. */
export const TERMS_VERSION = "2026-12-18";
export const TERMS_EFFECTIVE_DATE = "December 18, 2026";

interface TermsSection {
  title: string;
  body: ReactNode;
}

export const TERMS_SECTIONS: TermsSection[] = [
  {
    title: "1. Acceptance of these terms",
    body: (
      <p>
        By clicking “I agree” you confirm that you have read and accept these Terms and Conditions for HealthMoni (the
        “Software”), developed by bernas.dev. If you do not agree, do not use the Software.
      </p>
    ),
  },
  {
    title: "2. What HealthMoni does",
    body: (
      <p>
        HealthMoni reads performance and hardware information from the computer it runs on: CPU, memory, disk, network,
        battery, operating system details and uptime. It shows that information in a dashboard and can save it as reports.
      </p>
    ),
  },
  {
    title: "3. Your data stays on your computer",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>All metrics are collected and processed locally by the backend running on your machine.</li>
        <li>HealthMoni does not send your system data to bernas.dev or any third party, and contains no analytics or tracking.</li>
        <li>Reports and settings are saved as files on your computer. Your browser stores your theme and this acceptance.</li>
        <li>HealthMoni does not collect usernames, IP or MAC addresses, or the contents of your files.</li>
      </ul>
    ),
  },
  {
    title: "4. Information only, not a diagnosis",
    body: (
      <p>
        Readings come from the operating system and hardware firmware. They can be incomplete, delayed or reported
        inaccurately by the device. Health statuses (Healthy, Warning, Critical) compare usage with thresholds you control.
        High usage or battery wear is not proof of a hardware fault. Do not rely on HealthMoni as your only basis for repair,
        purchase, warranty or safety decisions; consult a qualified technician when in doubt.
      </p>
    ),
  },
  {
    title: "5. Acceptable use",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Use HealthMoni only on computers you own or are authorized to monitor.</li>
        <li>
          HealthMoni accepts connections from your own computer only by default. If you enable remote access, you are
          responsible for securing that network and for anyone who can reach the dashboard.
        </li>
        <li>Do not use the Software to break any law or to monitor other people without their consent.</li>
      </ul>
    ),
  },
  {
    title: "6. No warranty",
    body: (
      <p>
        The Software is provided “as is” and “as available”, without warranties of any kind, express or implied, including
        accuracy, availability, merchantability or fitness for a particular purpose.
      </p>
    ),
  },
  {
    title: "7. Limitation of liability",
    body: (
      <p>
        To the maximum extent permitted by law, bernas.dev is not liable for any direct, indirect, incidental or
        consequential damages arising from the use of, or inability to use, the Software, including data loss, hardware
        damage or decisions made based on its readings.
      </p>
    ),
  },
  {
    title: "8. Open-source license",
    body: (
      <p>
        HealthMoni’s source code is released under the MIT License. These terms govern how you use the application; the
        license governs how you may copy, modify and distribute the code.
      </p>
    ),
  },
  {
    title: "9. Changes to these terms",
    body: (
      <p>
        These terms may be updated. When they change, HealthMoni asks you to review and accept the new version before you
        can continue. You can withdraw your acceptance at any time from the Terms and Conditions link in the footer.
      </p>
    ),
  },
  {
    title: "10. Contact",
    body: (
      <p>
        Questions about these terms can be sent through{" "}
        <a href="https://bernas-ernesto.vercel.app" target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
          bernas.dev
        </a>
        .
      </p>
    ),
  },
];

export function TermsContent() {
  return (
    <div className="space-y-5 text-sm leading-relaxed text-fg-muted">
      <p className="text-xs text-fg-subtle">Effective date: {TERMS_EFFECTIVE_DATE} · Version {TERMS_VERSION}</p>
      {TERMS_SECTIONS.map((section) => (
        <section key={section.title}>
          <h3 className="mb-1.5 text-sm font-semibold text-fg">{section.title}</h3>
          {section.body}
        </section>
      ))}
    </div>
  );
}
