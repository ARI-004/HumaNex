import test from "node:test";
import assert from "node:assert/strict";
import { getStreamFailureDetails } from "../src/services/streamVideo.service.js";

test("Stream failure details retain useful metadata and redact sensitive values", () => {
  const error = Object.assign(new Error("Stream request failed"), {
    code: 17,
    apiError: {
      code: 17,
      message: "Invalid user humanex_user_987; contact patient@example.test; token=secret-token",
    },
    metadata: {
      responseCode: 403,
      responseHeaders: new Headers({ "x-request-id": "request-123" }),
    },
  });

  const details = getStreamFailureDetails(error, {
    stage: "upsert_users",
    callType: "humanex_consultation",
  });

  assert.deepEqual(details, {
    stage: "upsert_users",
    callType: "humanex_consultation",
    errorName: "Error",
    errorMessage: "Invalid user [REDACTED_USER_ID]; contact [REDACTED_EMAIL]; token=[REDACTED]",
    httpStatus: 403,
    providerErrorCode: "17",
    requestId: "request-123",
  });
  assert.doesNotMatch(JSON.stringify(details), /humanex_user_987|patient@example\.test|secret-token/);
});
