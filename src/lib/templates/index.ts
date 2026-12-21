import type { DocumentContent, DocumentNode, TemplateId } from "@/types";

const heading = (level: number, text: string): DocumentNode => ({
  type: "heading",
  attrs: { level },
  content: [{ type: "text", text }],
});

const paragraph = (text?: string): DocumentNode =>
  text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" };

const bulletList = (items: string[]): DocumentNode => ({
  type: "bulletList",
  content: items.map((item) => ({ type: "listItem", content: [paragraph(item)] })),
});

const orderedList = (items: string[]): DocumentNode => ({
  type: "orderedList",
  attrs: { start: 1 },
  content: items.map((item) => ({ type: "listItem", content: [paragraph(item)] })),
});

export type DocumentTemplate = {
  id: TemplateId;
  name: string;
  description: string;
  title: string;
  build: () => DocumentContent;
};

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: "blank",
    name: "Blank document",
    description: "Start with an empty page.",
    title: "Untitled document",
    build: () => ({ type: "doc", content: [] }),
  },
  {
    id: "meeting-notes",
    name: "Meeting notes",
    description: "Agenda, discussion and action items.",
    title: "Meeting notes",
    build: () => ({
      type: "doc",
      content: [
        heading(1, "Meeting notes"),
        paragraph("Date: "),
        paragraph("Attendees: "),
        heading(2, "Agenda"),
        orderedList(["Topic one", "Topic two"]),
        heading(2, "Discussion"),
        paragraph(),
        heading(2, "Decisions"),
        bulletList(["Decision"]),
        heading(2, "Action items"),
        bulletList(["Owner - task - due date"]),
      ],
    }),
  },
  {
    id: "project-proposal",
    name: "Project proposal",
    description: "Summary, goals, scope, timeline and risks.",
    title: "Project proposal",
    build: () => ({
      type: "doc",
      content: [
        heading(1, "Project proposal"),
        heading(2, "Summary"),
        paragraph("Describe the project in two or three sentences."),
        heading(2, "Goals"),
        bulletList(["Primary goal", "Secondary goal"]),
        heading(2, "Scope"),
        paragraph(),
        heading(2, "Timeline"),
        orderedList(["Milestone one", "Milestone two"]),
        heading(2, "Budget and resources"),
        paragraph(),
        heading(2, "Risks"),
        bulletList(["Risk and mitigation"]),
      ],
    }),
  },
  {
    id: "business-report",
    name: "Business report",
    description: "Executive summary, findings and recommendations.",
    title: "Business report",
    build: () => ({
      type: "doc",
      content: [
        heading(1, "Business report"),
        heading(2, "Executive summary"),
        paragraph("Summarise the key points for readers who only read this section."),
        heading(2, "Background"),
        paragraph(),
        heading(2, "Findings"),
        bulletList(["Finding one", "Finding two"]),
        { type: "blockquote", content: [paragraph("Highlight a key insight or quote.")] },
        heading(2, "Recommendations"),
        orderedList(["Recommendation one", "Recommendation two"]),
        heading(2, "Next steps"),
        paragraph(),
      ],
    }),
  },
];

export const TEMPLATE_IDS = DOCUMENT_TEMPLATES.map((template) => template.id) as [TemplateId, ...TemplateId[]];

export function getTemplate(id: TemplateId): DocumentTemplate {
  return DOCUMENT_TEMPLATES.find((template) => template.id === id) ?? DOCUMENT_TEMPLATES[0];
}
