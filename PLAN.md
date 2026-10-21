# PLAN.md — Visual Document RAG Assistant

Group 24 · Capstone project plan

## What it is

A web-based Visual Document RAG Assistant that lets users upload PDF documents, ask questions in natural language, and receive AI-generated answers grounded in the document's content — complete with page-level source references.

The system extracts text from digital PDFs, applies OCR to scanned pages, retrieves relevant passages and visual content (tables, charts, diagrams), and generates answers using a language model integrated with a vision-language model for selected visual interpretation.

It addresses a gap in traditional text-based RAG systems, which may struggle with scanned PDF pages, complex tables, charts, and diagrams, where important information is represented visually or where document structure is difficult to preserve. As a result, users may have difficulty retrieving accurate information from complex documents, and generated answers may lack reliable references to the original content.

The backend is written in Python, building on existing Python libraries and pretrained AI models for PDF processing, OCR, text and image embeddings, vector search, and answer generation.

## Who uses it

- Researchers, students, academics, and corporate professionals who need to analyze, summarize, and interact with specific source materials such as PDFs, Google Docs, slide decks, and other file formats.
- The development team (Group 24) — Mr. Thang Saoly, Mr. Tiek Chhunhour, Mr. Yeat David, Mr. Seu PuthPissoth, Mr. Taing Sothyvan, and Mr. Hem Eamsocheat — who build, test, and evaluate the prototype.

## What is in and what is out

### In scope

- User accounts with sign-up and login; every user must have an account to use the system.
- PDF upload and processing pipeline with page counting and metadata preservation.
- Text extraction from digital PDFs and OCR for scanned pages.
- Semantic search via embeddings and a vector database to retrieve relevant passages and their source pages.
- Visual content retrieval and interpretation for selected tables, charts, and diagrams using a vision-language model.
- AI answer generation with document name and page-number citations, plus an indicator when evidence is insufficient (the answer is never blocked).
- A simple web interface for uploading PDFs, asking questions, viewing answers, and inspecting referenced pages.
- Evaluation using a prepared question set: retrieval performance, answer correctness, citation accuracy, and response time, comparing digital vs. scanned PDFs and selected visual-content cases.

### Out of scope

- Training language or vision-language models from scratch (existing pretrained models only).
- Broad, general-purpose visual interpretation across all document types — visual handling is limited to a manageable set of examples.
- Multi-user collaboration features such as shared documents or shared conversations.

- Production-scale deployment; the deliverable is a working prototype.

## What it keeps

- User account details needed for sign-in.
- History of conversation, tied to the user's account and kept until the user chooses to delete it.
- Uploaded PDF files and their document metadata (file name, page count, page numbers). Where the source files are persisted (cloud or locally) is to be decided with the team after researching and thinking.
- Extracted text and OCR output, stored with page-level references to support source tracking.
- Embeddings of text passages (and selected visual content) stored in a vector database for semantic retrieval.
- Page images or references for visual content used in multimodal interpretation.
- Generated answers linked to their supporting document pages and citations.
- Evaluation artifacts: the test question set, expected answers, supporting pages, and measured results (retrieval quality, correctness, citation accuracy, response time).

## Who may do what

- Every user must sign in with an account to use the system. A user can see only their own documents and conversations.
- Any signed-in user may upload PDF documents, ask questions in natural language, read generated answers, and inspect the cited source pages.
- Any signed-in user may view the "insufficient evidence" notice when the system cannot answer reliably. The system never fabricates citations. The notice is a warning only; the answer is never blocked. The system still gives an answer based on the general knowledge of the AI model, to reduce hallucination. That answer is clearly labeled as not coming from the uploaded document and carries no page citations.
- The system performs all processing automatically: text extraction, OCR, indexing, retrieval, visual interpretation, and answer generation.
- The development team configures the pipeline, selects and integrates the models and tools, prepares the evaluation dataset, runs tests, and documents results.
- The user can delete the source reference document and the conversation.
- Deleting a source document removes the file and its extracted text, embeddings, and page images. Conversation history stays intact: past questions and answers remain visible, but their citations to the deleted document stop working (shown as unavailable or removed). New questions in the same conversation cannot retrieve from the deleted document, and can only use the general conversation context.
- Deleting a conversation removes its messages; it does not delete any uploaded documents.

## Done when

The project started on September 30, 2026. A fully completed system is delivered by the Capstone II final presentation on March 31, 2027, through these milestones:

- **M1 (Oct 09–19, 2026):** Finalized scope, requirements, related-work review, system architecture, and tool/model selection.
- **M2 (Oct 20–Nov 13, 2026):** Working PDF upload, page counting, text extraction, scanned-page detection, OCR integration, and page-level metadata storage.
- **M3 (Nov 14–Dec 16, 2026):** A text-based PDF RAG prototype with embeddings, vector search, question answering, and basic source references, presented at Capstone I.
- **M4 (Dec 17, 2026–Feb 19, 2027):** Visual-content retrieval and vision-language model integration for selected tables/diagrams, improved citations, and testing on both digital and scanned PDFs.
- **M5 (Feb 20–Mar 24, 2027):** Completed web interface, full system integration, testing, evaluation of retrieval and answer quality, and technical documentation.
- **M6 (Mar 25–31, 2027):** Completed prototype demonstrated — PDF question answering with page-level source references, evaluation results presented, and final documentation submitted.

By March 31, 2027, the deliverables also include an evaluation report, and documentation of the system's strengths and limitations when handling visual content.

## Questions for me

1. **File formats.** "Who uses it" mentions Google Docs, slide decks, and other file formats, but everything in scope is PDF only. Is PDF the only supported input for this prototype?
2. **Where files are stored.** Cloud or local is still undecided. Who decides, and by which milestone?
3. **Evaluation targets.** No numbers are given for what counts as good enough on retrieval, correctness, citation accuracy, or response time. How big should the question set be, which visual-content cases are "selected", and what results mean the evaluation passes?
