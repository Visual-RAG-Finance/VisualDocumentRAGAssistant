from fastapi import FastAPI

app = FastAPI(title="Visual Document RAG Assistant")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
