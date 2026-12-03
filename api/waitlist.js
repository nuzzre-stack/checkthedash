// Waitlist sign-up for the Check the Dash landing page.
// Runs as a Vercel serverless function. Saves the email as a contact in Resend.
//
// Needs two environment variables in the Vercel project:
//   RESEND_API_KEY              a Resend API key
//   RESEND_WAITLIST_SEGMENT_ID  the id of the "Check the Dash waitlist" segment

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DOORS = ["checkthedash.com", "checkthedashboard.com", "momsdashboard.com", "dadsdashboard.com"];

async function createContact(body) {
  return fetch("https://api.resend.com/contacts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const data = typeof req.body === "object" && req.body ? req.body : {};
  const email = String(data.email || "").trim().toLowerCase();

  // Hidden field real people never fill in. Bots do, so pretend it worked.
  if (data.website) return res.status(200).json({ ok: true });

  if (!EMAIL.test(email) || email.length > 320) {
    return res.status(400).json({ ok: false, error: "Please enter a valid email address." });
  }

  if (!process.env.RESEND_API_KEY || !process.env.RESEND_WAITLIST_SEGMENT_ID) {
    return res.status(503).json({ ok: false, error: "The waitlist is not set up yet." });
  }

  // Which domain they arrived through (moms, dads, or the main site).
  const host = String(data.source || "").toLowerCase().replace(/^www\./, "");
  const source = DOORS.includes(host) ? host : "other";

  const contact = {
    email,
    unsubscribed: false,
    segments: [{ id: process.env.RESEND_WAITLIST_SEGMENT_ID }],
  };

  try {
    let r = await createContact({ ...contact, properties: { signup_source: source } });
    // If the signup_source property does not exist in Resend, save without it.
    if (r.status === 400 || r.status === 422) r = await createContact(contact);
    // 409 means this email is already on the list, which is fine.
    if (r.ok || r.status === 409) return res.status(200).json({ ok: true });
    console.error("Resend rejected waitlist sign-up", r.status, await r.text());
  } catch (err) {
    console.error("Waitlist sign-up failed", err);
  }
  return res.status(502).json({ ok: false, error: "Something went wrong. Please try again." });
};
