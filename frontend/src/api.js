const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080"
).replace(/\/$/, "");

export async function fetchClimbs(token) {
  const response = await fetch(`${API_BASE_URL}/climbs`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to fetch climbs (${response.status}): ${errText}`);
  }
  return response.json();
}

export async function createClimb(token, climbPayload) {
  const response = await fetch(`${API_BASE_URL}/climbs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(climbPayload),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to create climb (${response.status}): ${errText}`);
  }
  return response.json();
}

export async function requestUploadUrl(token, climbId, file) {
  const response = await fetch(`${API_BASE_URL}/climbs/${climbId}/upload-url`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      filename: file.name,
      content_type: file.type || "image/jpeg",
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to get signed URL (${response.status}): ${errText}`);
  }
  return response.json();
}

export async function uploadFileToGcs(uploadUrl, file) {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type || "image/jpeg",
    },
    body: file,
  });

  if (!response.ok) {
    throw new Error(`Direct upload to GCS failed (${response.status})`);
  }
}

