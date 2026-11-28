
import os
import tempfile

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.pdf_processor import extract_text_from_pdf
from app.summerizer import summarize_report
from app.prescription_analyzer import analyze_prescription


# --------------------------------------------------
# FASTAPI APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="HumaNex AI Healthcare Assistant",
    description="Medical Report Summarizer and Prescription Analyzer",
    version="1.0"
)


# --------------------------------------------------
# CORS CONFIGURATION
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

MAX_FILE_SIZE = 10 * 1024 * 1024

ALLOWED_PRESCRIPTION_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp"
}


# --------------------------------------------------
# HOME ENDPOINT
# --------------------------------------------------

@app.get("/")
def home():

    return {
        "message": "HumaNex AI Backend is running",
        "features": [
            "Medical Report Summarizer",
            "Prescription Analyzer"
        ],
        "endpoints": [
            "/summarize-report",
            "/analyze-prescription"
        ]
    }


# --------------------------------------------------
# MEDICAL REPORT SUMMARIZER
# EXISTING FEATURE
# --------------------------------------------------

@app.post("/summarize-report")
async def summarize_medical_report(
    file: UploadFile = File(...)
):

    temp_path = None

    try:

        # 1. Validate PDF extension
        if (
            not file.filename
            or not file.filename.lower().endswith(".pdf")
        ):

            raise HTTPException(
                status_code=400,
                detail="Only PDF files are allowed."
            )

        # 2. Create a temporary PDF file
        with tempfile.NamedTemporaryFile(
            suffix=".pdf",
            delete=False
        ) as temp_file:

            temp_path = temp_file.name
            file_size = 0

            while True:

                chunk = await file.read(1024 * 1024)

                if not chunk:
                    break

                file_size += len(chunk)

                if file_size > MAX_FILE_SIZE:

                    raise HTTPException(
                        status_code=413,
                        detail="PDF size must not exceed 10 MB."
                    )

                temp_file.write(chunk)

        # 3. Validate PDF signature
        with open(temp_path, "rb") as pdf:

            if not pdf.read(5).startswith(b"%PDF-"):

                raise HTTPException(
                    status_code=400,
                    detail="Invalid PDF file."
                )

        # 4. Send PDF path to pdf_processor
        report_text = extract_text_from_pdf(temp_path)

        # 5. Send extracted text to Gemini
        summary = summarize_report(report_text)

        # 6. Return summary
        return {
            "success": True,
            "filename": file.filename,
            "summary": summary
        }

    except HTTPException:
        raise

    except ValueError as error:

        raise HTTPException(
            status_code=422,
            detail=str(error)
        )

    except Exception:

        raise HTTPException(
            status_code=500,
            detail="Unable to process the medical report."
        )

    finally:

        # Delete temporary PDF
        if temp_path and os.path.exists(temp_path):

            os.remove(temp_path)

        await file.close()


# --------------------------------------------------
# PRESCRIPTION ANALYZER
# NEW FEATURE
# --------------------------------------------------

@app.post("/analyze-prescription")
async def analyze_patient_prescription(
    file: UploadFile = File(...)
):

    try:

        # 1. Validate filename
        if not file.filename:

            raise HTTPException(
                status_code=400,
                detail="Please upload a prescription."
            )

        # 2. Validate file extension
        filename = file.filename.lower()

        allowed_extensions = (
            ".pdf",
            ".jpg",
            ".jpeg",
            ".png",
            ".webp"
        )

        if not filename.endswith(allowed_extensions):

            raise HTTPException(
                status_code=400,
                detail="Upload a PDF, JPG, JPEG, PNG, or WEBP file."
            )

        # 3. Validate MIME type
        mime_type = file.content_type

        if mime_type not in ALLOWED_PRESCRIPTION_TYPES:

            raise HTTPException(
                status_code=400,
                detail="Unsupported prescription file type."
            )

        # 4. Read uploaded prescription
        file_bytes = await file.read()

        # 5. Check empty file
        if not file_bytes:

            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty."
            )

        # 6. Check file size
        if len(file_bytes) > MAX_FILE_SIZE:

            raise HTTPException(
                status_code=413,
                detail="File size must not exceed 10 MB."
            )

        # 7. Analyze prescription using Gemini
        prescription_result = analyze_prescription(
            file_bytes,
            mime_type
        )

        # 8. Return prescription details
        return {
            "success": True,
            "filename": file.filename,
            "prescription": prescription_result,
            "doctor_verification_required": True
        }

    except HTTPException:
        raise

    except Exception:

        raise HTTPException(
            status_code=500,
            detail="Unable to analyze the prescription. Please try again."
        )

    finally:

        await file.close()
