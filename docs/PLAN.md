# PLAN.md — Finance Visual Document RAG Assistant

Group 24 · Capstone project plan

## What it is

A web-based Finance Visual Document RAG Assistant that lets Editors and Admins upload company financial PDFs and lets authorized employees ask questions in natural language, and receive AI-generated answers grounded in the documents — complete with page-level source references. Prototype 1 must read annual reports and financial statements and answer questions that find a figure, explain evidence, compare figures or periods, or calculate from figures in the documents. It does not give financial advice or forecasts.

The system extracts text from digital PDFs, applies OCR to scanned pages, retrieves relevant passages and visual content (especially financial tables and charts), and uses language and vision-language models for selected visual interpretation. Evaluation checks financial values together with their currencies, units, and reporting periods.

It addresses a gap in traditional text-based RAG systems, which may struggle with scanned PDF pages, complex tables, charts, and diagrams, where important information is represented visually or where document structure is difficult to preserve. As a result, users may have difficulty retrieving accurate information from complex documents, and generated answers may lack reliable references to the original content.

The backend is written in Python, building on existing Python libraries and pretrained AI models for PDF processing, OCR, text and image embeddings, vector search, and answer generation.

## Language roadmap

| Stage | Document and question languages | Target |
| :---- | :---- | :---- |
| Prototype 1 — current focus | English annual reports and financial statements; English questions and answers | English visual prototype by M4 |
| Prototype 2 — planned | Khmer financial PDFs and Khmer questions | Khmer prototype during M5 |
| Final product — planned | English and Khmer financial PDFs and questions in one system, including English questions about Khmer PDFs and Khmer questions about English PDFs; answers use the question's language | Bilingual demo by 31 March 2027 (M6) |

Khmer and bilingual support are future deliverables; current development focuses on English. Whether the interface itself needs Khmer translation is undecided. The same privacy and citation rules apply at every stage.

## Who uses it

- Employees of one company who need to ask questions about financial PDFs. Annual reports and financial statements are required for Prototype 1; support for other financial PDF types, such as invoices, has not been decided.
- The development team (Group 24) — Mr. Thang Saoly, Mr. Tiek Chhunhour, Mr. Yeat David, Mr. Seu PuthPissoth, Mr. Taing Sothyvan, and Mr. Hem Eamsocheat — who build, test, and evaluate the prototype.

## What is in and what is out

### In scope

- Financial PDFs only, with English annual reports and financial statements first, then Khmer, then cross-language English/Khmer questions by the final deadline.
- Finding figures, explaining cited evidence, comparing figures or reporting periods, and calculating from cited values. Calculations must show their input values and units.
- On-premise deployment: one installation runs inside a single company's network, used by that company's employees. Company data never leaves the company.
- Sign-in through the company's identity provider (single sign-on via OpenID Connect; Keycloak stands in for the company directory in the prototype). Every user must sign in; there is no public self sign-up.
- Roles: admin, editor, and employee.
- A company knowledge base with documents published by Editors and Admins. Each document can be company-wide or restricted to its owner and selected employees or groups. Admins can access all documents.
- PDF upload and processing pipeline with page counting and metadata preservation.
- Text extraction from digital PDFs and OCR for scanned pages.
- Semantic search via embeddings and a vector database to retrieve relevant passages and their source pages.
- Visual content retrieval and interpretation for selected tables, charts, and diagrams using a vision-language model.
- AI answer generation with document name and page-number citations. When a question is out of context or evidence is insufficient, ungrounded answers are blocked from hallucination: the system honestly informs the user that the uploaded sources do not cover the topic and highlights what the documents actually focus on.
- A simple web interface for uploading PDFs, asking questions, viewing answers, and inspecting referenced pages.
- Evaluation using a prepared Finance question set: retrieval performance, answer correctness, financial numerical accuracy (value, currency, unit, and period), citation accuracy, and response time, comparing digital vs. scanned PDFs, text vs. tables/charts, calculations, and English/Khmer same-language and cross-language cases.
- Multi-user collaboration features such as shared documents.
- Personal document collections that narrow what a chat searches (e.g. HR, Financials), chosen on the New chat screen. Included directly in initial database design and retrieval scoping. See [COLLECTIONS_PLAN.md](COLLECTIONS_PLAN.md).

### Out of scope

- Non-PDF file formats and broad, non-financial document coverage in this capstone.
- Financial advice and forecasts.
- Training language or vision-language models from scratch (existing pretrained models only).
- Broad, general-purpose visual interpretation across all document types — visual handling is limited to a manageable set of examples.
- Shared conversations, shared personal collections, and real-time collaboration. Document audiences can include existing company groups.
- Serving several companies from one installation (each company gets its own installation).

- Production-scale deployment; the deliverable is a working prototype.

## What it keeps

- A local user record linked to the company identity provider (identity ID, name, email, role). No passwords are stored by our application.
- History of conversation, tied to the user's account and kept until the user chooses to delete it.
- Uploaded PDF files and their document metadata (file name, page count, page numbers, owner, company-wide or restricted audience, processing stage and progress). Files are stored on the company's own server, not in the cloud.
- Extracted text and OCR output, stored with page-level references to support source tracking.
- Embeddings of text passages (and selected visual content) stored in a vector database for semantic retrieval.
- Page images or references for visual content used in multimodal interpretation.
- Generated answers linked to page citations and the document evidence supplied to generation, including evidence inherited from saved answers used as context.
- Evaluation artifacts: the test question set, expected answers, supporting pages, and measured results (retrieval quality, correctness, citation accuracy, response time).

## Who may do what

- Every user must sign in with their company account to use the system.
- **Normal User (employee):** use conversations and open and search documents in their audience. PDF uploads require Editor or Admin.
- **Editor:** use conversations, upload approved company financial PDFs, and manage the audience, retry, and deletion of documents they uploaded. The uploader is the document owner. Editors can make a document company-wide or grant access to named employees and existing company groups.
- **Admin:** use conversations, manage users through Keycloak, assign the Editor role, and upload, open, search, retry, delete, or change the audience of any document, subject to the usual processing-state checks.
- Conversations and personal collections belong to their creators. Document permission determines the available evidence and citations for every answer.
- Any signed-in user may receive the "not covered by your documents" response when the system cannot answer reliably. In that case no answer is generated from the AI model's general knowledge: the system says honestly that the documents the user can access do not cover the question, and lists the closest documents with a short note on what each one covers. The system never fabricates answers or citations.
- The system performs all processing automatically: text extraction, OCR, indexing, retrieval, visual interpretation, and answer generation.
- The development team configures the pipeline, selects and integrates the models and tools, prepares the evaluation dataset, runs tests, and documents results.
- Users can delete their own conversations. Editors can delete their own documents. Admins can delete any document.
- If a user loses access to any document supplied as evidence for a saved answer, the app shows an unavailable placeholder for that answer and its citations. The question and other authorized messages stay visible. The hidden answer is excluded from future model context.
- Deleting a source document removes the file and its extracted text, embeddings, page images, and collection links. Keep the source access record while saved answers depend on it, so previously authorized answers can remain visible and permission checks still apply. Citations to deleted pages show as unavailable. Future retrieval excludes deleted sources.
- Deleting a conversation removes its messages; it does not delete any uploaded documents.

## Done when

The project started on September 30, 2026. A fully completed system is delivered by the Capstone II final presentation on March 31, 2027, through these milestones:

- **M1 (Oct 09–19, 2026):** Finalized scope, requirements, related-work review, system architecture, and tool/model selection.
- **M2 (Oct 20–Nov 13, 2026):** Working English financial PDF upload, page counting, text extraction, scanned-page detection, OCR integration, and page-level metadata storage.
- **M3 (Nov 14–Dec 16, 2026):** An English text-based financial PDF RAG prototype with embeddings, vector search, question answering, and basic source references, presented at Capstone I.
- **M4 (Dec 17, 2026–Feb 19, 2027):** Complete Prototype 1 on English annual reports and financial statements, including figure lookup, explanation, comparison, calculations, visual retrieval for selected tables/charts, and digital/scanned PDF tests; begin Khmer work.
- **M5 (Feb 20–Mar 24, 2027):** Complete Prototype 2 for Khmer financial PDFs and questions, integrate English and Khmer in one system, and evaluate same-language and cross-language questions and financial numerical accuracy.
- **M6 (Mar 25–31, 2027):** Demonstrate the final bilingual English/Khmer product, including cross-language questions, grounded PDF answers, page references, evaluation results, and final documentation.

By March 31, 2027, the deliverables include a bilingual English/Khmer system, an evaluation report, and documented strengths and limitations for financial text, tables, charts, and scanned pages.

## Open decisions resolved (SCRUM-14 close-out)

### 1. Evaluation targets

The evaluation set for Prototype 1 (English) has **30 questions** drawn from 3 real English annual reports or financial statements. Questions are split across four types:

| Type | Count | Examples |
| :---- | :---- | :---- |
| Figure lookup | 8 | "What was total revenue in FY2024?" |
| Explanation | 7 | "Why did operating profit fall in Q3?" |
| Cross-period comparison | 7 | "How did net assets change from 2023 to 2024?" |
| Calculation | 8 | "What is the year-on-year growth rate of revenue from 2023 to 2024?" |

Visual content cases (tables, charts, scanned figures) must cover **at least 8 questions** in the set so the VLM path is exercised.

Pass thresholds for Prototype 1:

| Metric | How measured | Pass threshold |
| :---- | :---- | :---- |
| Retrieval Recall@5 | Fraction of questions where the gold chunk is in the top 5 | ≥ 0.80 |
| Answer correctness | Manual binary score (correct / incorrect) on the 30 questions | ≥ 0.70 |
| Numerical accuracy | Correct value + unit + reporting period in the answer | ≥ 0.70 (of numerical questions) |
| Citation accuracy | Fraction of citations pointing to the correct document + page | ≥ 0.90 |
| p95 response time | 95th-percentile end-to-end time, single user, text-only question | ≤ 15 s |

Thresholds are **starting targets** to be validated on the first evaluation run. If the system misses a threshold by a small margin, the team will document it and adjust at M4. `MIN_RELEVANCE_SCORE` (currently `0.3` in `.env.example`) must be tuned on the evaluation set before the M3 demo.

### 2. Additional financial PDF types

**Decision: PDF only, annual reports and financial statements only, for the entire capstone.**

Invoices, receipts, and other financial document types are out of scope for both Prototype 1 and Prototype 2. The team will not add support for them unless a supervisor explicitly asks for it. This decision removes ambiguity and focuses the evaluation on the agreed document types.

### 3. Interface language

**Decision: English only for Prototype 1 and Prototype 2 UI.**

Menus, buttons, labels, and system messages stay in English through the entire capstone. Cross-language capability means the system answers Khmer questions about English PDFs (and vice versa) in the question's language — it does not mean the navigation is translated into Khmer. If a company deploying Prototype 2 needs a Khmer UI, that is a post-capstone customisation.

### 4. Python version

**Decision: Python 3.12.**

All six members use Python 3.12. `pyproject.toml` already pins `requires-python = ">=3.12,<3.13"`. Python 3.13+ is excluded until every ML dependency (Docling, Sentence Transformers, PyMuPDF) ships wheels for it.
