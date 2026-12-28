import type { EmailTemplateKey } from '@ga-app/shared';

export interface DefaultEmailTemplate {
  key: EmailTemplateKey;
  subject: string;
  bodyMjml: string;
}

function wrapMjml(heading: string, bodyBlocks: string, ctaLabel: string): string {
  return `<mjml>
  <mj-head>
    <mj-attributes>
      <mj-all font-family="Lato, Helvetica, Arial, sans-serif" />
      <mj-text color="#000000" font-size="15px" line-height="1.6" />
    </mj-attributes>
  </mj-head>
  <mj-body background-color="#f2fbfe">
    <mj-section background-color="#2e3192" padding="20px 24px">
      <mj-column>
        <mj-text color="#ffffff" font-size="20px" font-weight="700" padding="0">
          ${heading}
        </mj-text>
      </mj-column>
    </mj-section>
    <mj-section background-color="#ffffff" padding="24px">
      <mj-column>
${bodyBlocks}
        <mj-button background-color="#2e3192" color="#ffffff" border-radius="4px" font-weight="600" href="{{url}}" padding-top="16px">
          ${ctaLabel}
        </mj-button>
      </mj-column>
    </mj-section>
    <mj-section padding="12px 24px">
      <mj-column>
        <mj-text color="#525252" font-size="12px" align="center">
          Sent automatically by the GA app. Please do not reply directly to this message.
        </mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`;
}

export const DEFAULT_EMAIL_TEMPLATES: Record<EmailTemplateKey, DefaultEmailTemplate> = {
  'notify-new-question': {
    key: 'notify-new-question',
    subject: 'New question on "{{title}}"',
    bodyMjml: wrapMjml(
      'New Question Posted',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>A new question has been submitted on the topic <strong>{{title}}</strong>:</mj-text>
        <mj-text background-color="#f2fbfe" padding="12px 16px">{{detail}}</mj-text>`,
      'View Topic & Answer',
    ),
  },
  'notify-new-answer': {
    key: 'notify-new-answer',
    subject: 'Your question on "{{title}}" received an answer',
    bodyMjml: wrapMjml(
      'New Answer Available',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>An answer has been posted to your question on <strong>{{title}}</strong>:</mj-text>
        <mj-text background-color="#f2fbfe" padding="12px 16px">{{detail}}</mj-text>`,
      'Read the Answer',
    ),
  },
  'notify-application-approved': {
    key: 'notify-application-approved',
    subject: 'Application approved: {{title}}',
    bodyMjml: wrapMjml(
      'Application Approved',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>Good news! Your application for <strong>{{title}}</strong> has been approved.</mj-text>
        <mj-text background-color="#f2fbfe" padding="12px 16px">{{message}}</mj-text>`,
      'View the Call',
    ),
  },
  'notify-application-rejected': {
    key: 'notify-application-rejected',
    subject: 'Application update: {{title}}',
    bodyMjml: wrapMjml(
      'Application Update',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>Your application for <strong>{{title}}</strong> was not approved at this time.</mj-text>
        <mj-text background-color="#f2fbfe" padding="12px 16px">{{message}}</mj-text>
        <mj-text>While the call is open, you may revise and resubmit your application.</mj-text>`,
      'Review & Resubmit',
    ),
  },
  'notify-voting-open': {
    key: 'notify-voting-open',
    subject: 'Voting is now open: {{title}}',
    bodyMjml: wrapMjml(
      'Voting Is Open',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>You can now vote on <strong>{{title}}</strong>.</mj-text>
        <mj-text>Sign in to the GA app with your ESN Accounts credentials to cast your vote.</mj-text>`,
      'Open Voting App',
    ),
  },
  'notify-new-communication': {
    key: 'notify-new-communication',
    subject: 'New announcement: {{title}}',
    bodyMjml: wrapMjml(
      'New Announcement',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>There is a new announcement: <strong>{{title}}</strong></mj-text>
        <mj-text background-color="#f2fbfe" padding="12px 16px">{{detail}}</mj-text>`,
      'Read Announcement',
    ),
  },
  'notify-upcoming-deadline': {
    key: 'notify-upcoming-deadline',
    subject: 'Reminder: {{title}}',
    bodyMjml: wrapMjml(
      'Reminder',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>This is a reminder about: <strong>{{title}}</strong></mj-text>
        <mj-text background-color="#f2fbfe" padding="12px 16px">{{detail}}</mj-text>`,
      'Open Calendar',
    ),
  },
  'notify-guest-voting-code': {
    key: 'notify-guest-voting-code',
    subject: 'One-time guest voting code for {{title}}',
    bodyMjml: wrapMjml(
      'Guest Voting Access',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>A one-time voting link has been generated for your seat in <strong>{{title}}</strong>.</mj-text>
        <mj-text>Keep this link private; it can only be used once to cast your vote.</mj-text>`,
      'Cast Guest Vote',
    ),
  },
  'notify-proposal-reviewed': {
    key: 'notify-proposal-reviewed',
    subject: 'Your proposal "{{title}}" was checked',
    bodyMjml: wrapMjml(
      'Your Proposal Was Checked',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>There is news about your proposal <strong>{{title}}</strong>:</mj-text>
        <mj-text background-color="#f2fbfe" padding="12px 16px">{{detail}}</mj-text>`,
      'Open the Proposal',
    ),
  },
  'notify-account-removal': {
    key: 'notify-account-removal',
    subject: 'Your account in {{title}} will be removed',
    bodyMjml: wrapMjml(
      'Your Account Will Be Removed',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>You have not signed in to <strong>{{title}}</strong> for a long time. To protect your personal data, the app removes your account after <strong>{{detail}}</strong>.</mj-text>
        <mj-text>If you want to keep it, sign in before that date. If not, you do not have to do anything. Questions and answers you wrote stay without your name, and your votes stay counted. Your ESN account itself does not change.</mj-text>`,
      'Sign In to Keep It',
    ),
  },
  'notify-data-deletion': {
    key: 'notify-data-deletion',
    subject: 'Old personal data will be deleted from {{title}}',
    bodyMjml: wrapMjml(
      'Old Personal Data Will Be Deleted',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>You are an administrator of the app. To protect people, it deletes personal data that is no longer needed. From <strong>{{title}}</strong> it deletes for the first time:</mj-text>
        <mj-text background-color="#f2fbfe" padding="12px 16px">{{detail}}</mj-text>
        <mj-text>Votes, results, proposals, decisions, topics, questions and answers always stay. You do not have to do anything. If you still need the old data, export it before that date, or postpone the deletion by three months.</mj-text>`,
      'See or Postpone',
    ),
  },
  'notify-delegation-reviewed': {
    key: 'notify-delegation-reviewed',
    subject: 'Your registration for {{title}} was checked',
    bodyMjml: wrapMjml(
      'Your Registration Was Checked',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>There is news about the delegates or proxy you registered for <strong>{{title}}</strong>:</mj-text>
        <mj-text background-color="#f8fafc" padding="12px 16px">{{detail}}</mj-text>`,
      'Open the Registration',
    ),
  },
  'notify-proxy-asked': {
    key: 'notify-proxy-asked',
    subject: 'You are asked to hold a proxy for {{title}}',
    bodyMjml: wrapMjml(
      'You Are Asked to Hold a Proxy',
      `        <mj-text>Hello {{user}},</mj-text>
        <mj-text>{{detail}} asks you to cast its vote at <strong>{{title}}</strong>.</mj-text>
        <mj-text>The proxy only counts after you accept it in the app. You can also decline it, and then {{detail}} chooses somebody else.</mj-text>`,
      'Accept or Decline',
    ),
  },
};

export function getSampleEmailVariables(
  appOrigin: string,
  userName = 'Alex Delegate',
): Record<string, string> {
  const cleanOrigin = appOrigin.replace(/\/+$/, '');
  return {
    user: userName,
    title: 'ESN General Assembly Sample',
    detail: 'Sample summary details for preview and email delivery testing.',
    url: `${cleanOrigin}/dashboard`,
    message: 'Sample review note from the organizing committee.',
  };
}
