import type { AttendanceEvent } from './attendance';
import { personKindLabels, type Person } from './domain';
import type { AttendanceReport } from './reports';

type PdfReport = {
  filename: string;
  periodLabel: string;
  title: string;
  subtitle: string;
  summary: Array<{ label: string; value: string; detail: string }>;
  includeEventColumn: boolean;
  events: AttendanceEvent[];
};

const PAGE_WIDTH = 1240;
const PAGE_HEIGHT = 1754;
const PAGE_MARGIN = 80;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;
const BODY_TOP = 360;
const CONTINUATION_TOP = 266;
const ROW_HEIGHT = 38;
const TABLE_HEADER_HEIGHT = 42;
const TABLE_BOTTOM = PAGE_HEIGHT - 112;
const EVENT_COLUMN_WIDTH = 220;
const PERSON_COLUMN_WIDTH = 420;
const TYPE_COLUMN_WIDTH = 140;
const AREA_COLUMN_WIDTH = 240;

type PdfRow = {
  eventId: string;
  event: string;
  person: string;
  type: string;
  area: string;
  height: number;
  lines: [string[], string[], string[], string[]];
};

export function reportLines(report: AttendanceReport, people: Person[]): string[] {
  const names = new Map(people.map((person) => [person.id, person.name]));

  return [
    `Number of events: ${report.events.length}`,
    `Total attendance (distinct people): ${report.distinctPeople}`,
    `Individual check-ins: ${report.individualCheckIns}`,
    `Manual headcounts: ${report.manualHeadcountTotal} (separate; do not add to check-ins)`,
    'Open events are included and labelled. Their attendance may change.',
    '',
    ...report.events.flatMap((event) => [
      `${event.label} — ${event.date} ${event.startsAt} — ${event.status === 'open' ? 'Open' : 'Complete'}`,
      `Check-ins: ${event.attendeeIds.length} | Manual headcount: ${event.manualHeadcount ?? 'Not recorded'}`,
      ...event.attendeeIds.map((id) => `  • ${names.get(id) ?? 'Person record unavailable'}`),
      ...(event.attendeeIds.length ? [] : ['  No individual attendees recorded.']),
      ''
    ])
  ];
}

export function eventPdfFilename(event: AttendanceEvent): string {
  const label =
    event.label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'event';

  return `attendance-${event.date}-${label}.pdf`;
}

// Raster pages preserve Unicode names visually without a font dependency.
// The accessible, selectable source remains the HTML report.
export function downloadAttendancePdf(report: AttendanceReport, people: Person[]): void {
  downloadReport(
    {
      filename: `attendance-${report.start}-${report.end}.pdf`,
      periodLabel: report.label,
      title: 'Attendance report',
      subtitle: `${report.start} to ${report.end}`,
      summary: [
        { label: 'Events', value: String(report.events.length), detail: 'Open and completed' },
        {
          label: 'Distinct people',
          value: String(report.distinctPeople),
          detail: 'Checked in during this period'
        },
        {
          label: 'Individual check-ins',
          value: String(report.individualCheckIns),
          detail: 'All recorded check-ins'
        },
        {
          label: 'Manual headcounts',
          value: String(report.manualHeadcountTotal),
          detail: 'Recorded separately'
        }
      ],
      includeEventColumn: true,
      events: report.events
    },
    people
  );
}

export function downloadAttendanceEventPdf(event: AttendanceEvent, people: Person[]): void {
  downloadReport(
    {
      filename: eventPdfFilename(event),
      periodLabel: `${event.typeLabel} · ${formatDate(event.date)}`,
      title: event.label,
      subtitle: `${event.status === 'open' ? 'Open event' : 'Completed event'} · ${event.startsAt}${event.leader ? ` · ${event.leader}` : ''}`,
      summary: [
        {
          label: 'Individual attendees',
          value: String(event.attendeeIds.length),
          detail: 'People checked in'
        },
        {
          label: 'Manual headcount',
          value: event.manualHeadcount === null ? 'Not recorded' : String(event.manualHeadcount),
          detail: 'Separate from check-ins'
        }
      ],
      includeEventColumn: false,
      events: [event]
    },
    people
  );
}

function downloadReport(report: PdfReport, people: Person[]): void {
  const canvas = document.createElement('canvas');

  canvas.width = PAGE_WIDTH;
  canvas.height = PAGE_HEIGHT;
  const context = canvas.getContext('2d');

  if (!context) throw new Error('PDF export is unavailable in this browser.');

  const peopleById = new Map(people.map((person) => [person.id, person]));

  context.font = '18px sans-serif';
  const rows: PdfRow[] = report.events.flatMap((event) => {
    const eventDescription = `${event.label} · ${event.date} ${event.startsAt} · ${event.status === 'open' ? 'Open' : 'Complete'} · ${event.attendeeIds.length} check-ins · Manual ${event.manualHeadcount ?? 'not recorded'}`;
    const peopleRows = event.attendeeIds.map((id) => {
      const person = peopleById.get(id);

      return createPdfRow(
        context,
        {
          eventId: event.id,
          event: eventDescription,
          person: person?.name ?? 'Person record unavailable',
          type: person ? personKindLabels[person.kind] : 'Unavailable',
          area: person?.neighbourhood || 'Unavailable'
        },
        report.includeEventColumn
      );
    });

    return peopleRows.length
      ? peopleRows
      : [
          createPdfRow(
            context,
            {
              eventId: event.id,
              event: eventDescription,
              person: 'No individual attendees recorded',
              type: '—',
              area: '—'
            },
            report.includeEventColumn
          )
        ];
  });
  const pages = paginateRows(rows);
  const images: Uint8Array[] = [];

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    drawPage(context, report, pages[pageIndex], pageIndex, pages.length);
    const binary = atob(canvas.toDataURL('image/jpeg', 0.93).split(',')[1]);

    images.push(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
  }

  downloadPdfImages(images, report.filename);
}

function drawPage(
  context: CanvasRenderingContext2D,
  report: PdfReport,
  rows: PdfRow[],
  pageIndex: number,
  pageCount: number
): void {
  context.fillStyle = '#fbf9f2';
  context.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
  context.fillStyle = '#31543b';
  context.fillRect(0, 0, PAGE_WIDTH, 22);
  context.fillStyle = '#24271f';
  context.font = '600 25px sans-serif';
  context.fillText('Eglise', PAGE_MARGIN, 72);
  context.fillStyle = '#62695a';
  context.font = '22px sans-serif';
  context.fillText(report.periodLabel, PAGE_MARGIN, 108);
  context.fillStyle = '#24271f';
  context.font = 'bold 46px Georgia, serif';
  drawTruncatedText(context, report.title, PAGE_MARGIN, 172, CONTENT_WIDTH);
  context.fillStyle = '#62695a';
  context.font = '24px sans-serif';
  drawTruncatedText(context, report.subtitle, PAGE_MARGIN, 210, CONTENT_WIDTH);
  context.fillStyle = '#d7d0bf';
  context.fillRect(PAGE_MARGIN, 238, CONTENT_WIDTH, 1);

  if (pageIndex === 0) drawSummary(context, report.summary);

  const tableTop = pageIndex === 0 ? BODY_TOP : CONTINUATION_TOP;
  const isEventReport = !report.includeEventColumn;
  const columns = isEventReport
    ? [PAGE_MARGIN + 16, PAGE_MARGIN + 536, PAGE_MARGIN + 716]
    : [
        PAGE_MARGIN + 16,
        PAGE_MARGIN + 16 + EVENT_COLUMN_WIDTH,
        PAGE_MARGIN + 16 + EVENT_COLUMN_WIDTH + PERSON_COLUMN_WIDTH,
        PAGE_MARGIN + 16 + EVENT_COLUMN_WIDTH + PERSON_COLUMN_WIDTH + TYPE_COLUMN_WIDTH
      ];

  context.fillStyle = '#31543b';
  context.fillRect(PAGE_MARGIN, tableTop, CONTENT_WIDTH, TABLE_HEADER_HEIGHT);
  context.fillStyle = '#ffffff';
  context.font = '600 18px sans-serif';
  if (isEventReport) {
    context.fillText('PERSON', columns[0], tableTop + 27);
    context.fillText('TYPE', columns[1], tableTop + 27);
    context.fillText('NEIGHBOURHOOD', columns[2], tableTop + 27);
  } else {
    context.fillText('EVENT', columns[0], tableTop + 27);
    context.fillText('PERSON', columns[1], tableTop + 27);
    context.fillText('TYPE', columns[2], tableTop + 27);
    context.fillText('NEIGHBOURHOOD', columns[3], tableTop + 27);
  }

  let top = tableTop + TABLE_HEADER_HEIGHT;

  rows.forEach((row, index) => {
    context.fillStyle = index % 2 ? '#f3eee3' : '#ffffff';
    context.fillRect(PAGE_MARGIN, top, CONTENT_WIDTH, row.height);
    context.fillStyle = '#d7d0bf';
    context.fillRect(PAGE_MARGIN, top + row.height - 1, CONTENT_WIDTH, 1);
    context.fillStyle = '#24271f';
    context.font = '18px sans-serif';
    if (isEventReport) {
      drawTextLines(context, row.lines[1], columns[0], top + 24);
      context.fillStyle = '#62695a';
      drawTextLines(context, row.lines[2], columns[1], top + 24);
      drawTextLines(context, row.lines[3], columns[2], top + 24);
    } else {
      drawTextLines(context, row.lines[0], columns[0], top + 24);
      drawTextLines(context, row.lines[1], columns[1], top + 24);
      context.fillStyle = '#62695a';
      drawTextLines(context, row.lines[2], columns[2], top + 24);
      drawTextLines(context, row.lines[3], columns[3], top + 24);
    }
    top += row.height;
  });

  context.fillStyle = '#d7d0bf';
  context.fillRect(PAGE_MARGIN, PAGE_HEIGHT - 92, CONTENT_WIDTH, 1);
  context.fillStyle = '#62695a';
  context.font = '18px sans-serif';
  context.fillText('Eglise attendance records', PAGE_MARGIN, PAGE_HEIGHT - 54);
  context.textAlign = 'right';
  context.fillText(
    `Page ${pageIndex + 1} of ${pageCount}`,
    PAGE_WIDTH - PAGE_MARGIN,
    PAGE_HEIGHT - 54
  );
  context.textAlign = 'left';
}

function createPdfRow(
  context: CanvasRenderingContext2D,
  values: Pick<PdfRow, 'eventId' | 'event' | 'person' | 'type' | 'area'>,
  includeEventColumn: boolean
): PdfRow {
  const lines: PdfRow['lines'] = [
    includeEventColumn ? wrapText(context, values.event, EVENT_COLUMN_WIDTH - 24) : [],
    wrapText(context, values.person, includeEventColumn ? PERSON_COLUMN_WIDTH - 24 : 496),
    wrapText(context, values.type, includeEventColumn ? TYPE_COLUMN_WIDTH - 24 : 156),
    wrapText(context, values.area, includeEventColumn ? AREA_COLUMN_WIDTH - 24 : 308)
  ];

  return { ...values, lines, height: rowHeight(lines) };
}

function rowHeight(lines: PdfRow['lines']): number {
  return Math.max(ROW_HEIGHT, Math.max(...lines.map((column) => column.length)) * 22 + 14);
}

function paginateRows(rows: PdfRow[]): PdfRow[][] {
  const pages: PdfRow[][] = [];
  let currentPage: PdfRow[] = [];
  let usedHeight = TABLE_HEADER_HEIGHT;

  for (const row of rows) {
    const pageTop = pages.length === 0 ? BODY_TOP : CONTINUATION_TOP;
    const availableHeight = TABLE_BOTTOM - pageTop;
    let visibleRow = row;

    if (row.lines[0].length && currentPage.at(-1)?.eventId === row.eventId) {
      const [, person, type, area] = row.lines;
      const lines: PdfRow['lines'] = [[], person, type, area];

      visibleRow = { ...row, lines, height: rowHeight(lines) };
    }
    if (currentPage.length && usedHeight + visibleRow.height > availableHeight) {
      pages.push(currentPage);
      currentPage = [];
      usedHeight = TABLE_HEADER_HEIGHT;
      visibleRow = row;
    }
    currentPage.push(visibleRow);
    usedHeight += visibleRow.height;
  }

  pages.push(currentPage);

  return pages;
}

function wrapText(context: CanvasRenderingContext2D, value: string, maxWidth: number): string[] {
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;

    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = word;

    while (context.measureText(line).width > maxWidth) {
      let splitAt = line.length - 1;

      while (splitAt > 1 && context.measureText(line.slice(0, splitAt)).width > maxWidth) {
        splitAt -= 1;
      }
      lines.push(line.slice(0, splitAt));
      line = line.slice(splitAt);
    }
  }
  if (line) lines.push(line);

  return lines.length ? lines : ['—'];
}

function drawTextLines(
  context: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  firstBaseline: number
): void {
  lines.forEach((line, index) => context.fillText(line, x, firstBaseline + index * 22));
}

function drawSummary(context: CanvasRenderingContext2D, summary: PdfReport['summary']): void {
  const gap = 16;
  const cardWidth = (CONTENT_WIDTH - gap * (summary.length - 1)) / summary.length;

  summary.forEach((item, index) => {
    const left = PAGE_MARGIN + index * (cardWidth + gap);

    context.fillStyle = '#eee8da';
    context.fillRect(left, 266, cardWidth, 84);
    context.fillStyle = '#62695a';
    context.font = '17px sans-serif';
    drawTruncatedText(context, item.label, left + 16, 292, cardWidth - 32);
    context.fillStyle = '#24271f';
    context.font = 'bold 27px sans-serif';
    drawTruncatedText(context, item.value, left + 16, 321, cardWidth - 32);
    context.fillStyle = '#62695a';
    context.font = '15px sans-serif';
    drawTruncatedText(context, item.detail, left + 16, 340, cardWidth - 32);
  });
}

function drawTruncatedText(
  context: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  maxWidth: number
): void {
  if (context.measureText(value).width <= maxWidth) {
    context.fillText(value, x, y);

    return;
  }

  let text = value;

  while (text.length && context.measureText(`${text}…`).width > maxWidth) text = text.slice(0, -1);
  context.fillText(`${text}…`, x, y);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date(`${value}T12:00:00Z`));
}

function downloadPdfImages(images: Uint8Array[], filename: string): void {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let length = 0;

  function append(value: string | Uint8Array): void {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;

    chunks.push(bytes);
    length += bytes.length;
  }

  function object(id: number, body: string, stream?: Uint8Array): void {
    offsets[id] = length;
    append(`${id} 0 obj\n${body}\n`);
    if (stream) {
      append('stream\n');
      append(stream);
      append('\nendstream\n');
    }
    append('endobj\n');
  }

  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(
    2,
    `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, index) => `${3 + index * 3} 0 R`).join(' ')}] >>`
  );
  images.forEach((bytes, index) => {
    const id = 3 + index * 3;
    const commands = encoder.encode('q 595 0 0 842 0 0 cm /Image Do Q');

    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Image ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`
    );
    object(
      id + 1,
      `<< /Type /XObject /Subtype /Image /Width ${PAGE_WIDTH} /Height ${PAGE_HEIGHT} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`,
      bytes
    );
    object(id + 2, `<< /Length ${commands.length} >>`, commands);
  });
  const xref = length;

  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach((offset) => append(`${String(offset).padStart(10, '0')} 00000 n \n`));
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const output = new Uint8Array(length);
  let position = 0;

  for (const chunk of chunks) {
    output.set(chunk, position);
    position += chunk.length;
  }
  const url = URL.createObjectURL(new Blob([output], { type: 'application/pdf' }));
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
