# P1 M3: Supabase Auth emails through Vercel

Recorded when Ibrahim merges this approval-only pull request. His merge is the approval.

TC-P1M3-01 · Approved · 13 Dec 2026 · Ibrahim, by merging this pull request (asked on the call: "for shift disk and Qdisk, we need to turn off the SMTP settings on Superbase. and use only Versal") · adds the Supabase Send Email hook at /api/auth/send-email, so Supabase Auth emails go through Resend with the app's own key and Supabase's custom SMTP can be turned off
