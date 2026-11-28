export type CommunicationTemplate = {
  title: string;
  subject: string;
  body: string;
  footerNote: string;
};

export const communicationTemplates: Record<string, CommunicationTemplate> = {
  letter: {
    title: "Formal school letter",
    subject: "School communication",
    body: "Dear [recipient],\n\n[Write the purpose of this letter and the key information the recipient needs.]\n\nPlease contact the school office if you need any further information.\n\nYours sincerely,",
    footerNote: "",
  },
  announcement: {
    title: "School announcement",
    subject: "Important school announcement",
    body: "Dear students, staff, parents, and guardians,\n\nWe would like to share the following announcement:\n\n[Add the announcement and any action required.]\n\nThank you for your attention and continued support.",
    footerNote: "Please contact the school office if you have any questions.",
  },
  meeting_notice: {
    title: "Meeting notice",
    subject: "Notice of meeting",
    body: "Dear [recipient or school community],\n\nYou are invited to attend the meeting described above. The meeting will cover the following matters:\n\n[Add the agenda or purpose of the meeting.]\n\nPlease arrive on time. We look forward to your participation.",
    footerNote: "Please confirm your attendance with the school office.",
  },
  circular: {
    title: "School circular",
    subject: "School circular",
    body: "Dear parents, guardians, students, and staff,\n\nThis circular is to inform you that:\n\n[Add the information, dates, and any steps that need to be taken.]\n\nPlease keep this circular for your reference. Thank you for your cooperation.",
    footerNote: "For clarification, please contact the school office.",
  },
  memo: {
    title: "Internal staff memo",
    subject: "Staff information",
    body: "To: School staff\n\nPurpose:\n[State the purpose of this memo.]\n\nDetails:\n[Add the relevant information and any action required.]\n\nThank you for your attention.",
    footerNote: "For internal school use.",
  },
  invitation: {
    title: "School invitation",
    subject: "Invitation to a school event",
    body: "Dear [recipient],\n\nThe school is pleased to invite you to [event name].\n\n[Add a short description of the event and any preparation guests should know about.]\n\nWe would be delighted by your presence and participation.",
    footerNote: "Please let the school office know if you will attend.",
  },
  other: {
    title: "School document",
    subject: "School communication",
    body: "Dear [recipient or school community],\n\n[Write your message here. Include any important details, dates, and actions required.]\n\nThank you.",
    footerNote: "",
  },
};
