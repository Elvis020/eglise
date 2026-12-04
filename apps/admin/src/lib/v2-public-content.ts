/** Church-approved content can be added here once supplied. */
export type ChurchMedia = {
  id: string;
  title: string;
  description: string;
  url: string | null;
};

export type ApprovedNotice = {
  id: string;
  title: string;
  body: string;
  date: string;
};

export const churchMedia: ChurchMedia[] = [
  {
    id: 'church-notes',
    title: 'Church Notes',
    description: 'Written notes from church sermons, shared through Telegram.',
    url: null
  },
  {
    id: 'sermon-audio',
    title: 'Edited sermon audio',
    description: 'Edited Sunday sermon recordings, shared on a separate channel.',
    url: null
  }
];

// Only include dated notices approved for publication; the regular programme is separate.
export const approvedNotices: ApprovedNotice[] = [];
