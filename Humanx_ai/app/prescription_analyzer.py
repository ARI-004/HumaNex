
import os
import json

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY")
)


def analyze_prescription(file_bytes, mime_type):

    prompt = """
    You are a prescription information extraction assistant
    for the HumaNex healthcare assistance system.

    Your task is to extract and explain the information
    written in the uploaded prescription.

    Return ONLY valid JSON in this format:

    {
        "prescription_summary": "",
        "medicines": [
            {
                "medicine_name": "",
                "original_text": "",
                "strength": "",
                "dosage": "",
                "frequency": "",
                "duration": "",
                "quantity": "",
                "patient_explanation": "",
                "uncertain_fields": []
            }
        ],
        "general_instructions": [],
        "warnings": [],
        "doctor_verification_required": true
    }

    Rules:

    1. Extract only information present in the prescription.
    2. Preserve medicine names and strengths exactly as written.
    3. Do not invent missing dosage or frequency.
    4. Do not calculate quantity unless explicitly stated.
    5. Do not recommend additional medicines.
    6. Do not recommend medicine substitutions.
    7. Do not tell the patient to start, stop, or change medicines.
    8. Explain readable instructions in simple language.
    9. Mark unclear handwriting or uncertain medicine names.
    10. Put unclear fields in uncertain_fields.
    11. Add warnings for information that needs confirmation.
    12. Never diagnose the patient.
    13. Always require doctor or pharmacist verification.
    14. Do not include patient name, address, phone number,
        or other unnecessary personal identifiers.
    15. Return valid JSON only. Do not use Markdown fences.

    This system explains the prescription.
    It does not replace a doctor or pharmacist.
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=[
            types.Part.from_bytes(
                data=file_bytes,
                mime_type=mime_type
            ),
            prompt
        ]
    )

    response_text = response.text.strip()

    # Remove Markdown JSON fences if the model adds them.
    if response_text.startswith("```"):
        response_text = response_text.split(
            "\n", 1
        )[1]

        response_text = response_text.rsplit(
            "```", 1
        )[0].strip()

    result = json.loads(response_text)

    return result
