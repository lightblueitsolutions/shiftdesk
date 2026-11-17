/**
 * Sample data for the public site's product screens. The screens are the real
 * ShiftDesk layout; only these names, times and amounts are made up, and the
 * site says so under the screens.
 */

export type SampleDoctor = {
  name: string;
  initials: string;
  category: "Permanent" | "On-Call";
  specialty: string;
  gender: "F" | "M";
};

const d = (name: string, category: SampleDoctor["category"], specialty: string, gender: SampleDoctor["gender"]): SampleDoctor => {
  const parts = name.replace(/^Dr\.\s*/, "").split(" ");
  return { name, initials: (parts[0][0] + parts[parts.length - 1][0]).toUpperCase(), category, specialty, gender };
};

export const DOCTORS = {
  anjali: d("Dr. Anjali Menon", "Permanent", "General Medicine", "F"),
  arjun: d("Dr. Arjun Nair", "Permanent", "Paediatrics", "M"),
  fathima: d("Dr. Fathima Rahman", "Permanent", "Gynaecology", "F"),
  sreekanth: d("Dr. Sreekanth Pillai", "On-Call", "Emergency", "M"),
  meera: d("Dr. Meera Varghese", "Permanent", "Dermatology", "F"),
  thomas: d("Dr. Thomas Kurian", "On-Call", "General Medicine", "M"),
  priya: d("Dr. Priya Malhotra", "Permanent", "ENT", "F"),
  vikram: d("Dr. Vikram Rathore", "Permanent", "Orthopaedics", "M"),
  neha: d("Dr. Neha Gupta", "On-Call", "General Medicine", "F"),
  aditya: d("Dr. Aditya Verma", "Permanent", "Cardiology", "M"),
  karthik: d("Dr. Karthik Subramanian", "Permanent", "General Medicine", "M"),
  lakshmi: d("Dr. Lakshmi Iyer", "On-Call", "Paediatrics", "F"),
  imran: d("Dr. Imran Qureshi", "Permanent", "Emergency", "M"),
  sana: d("Dr. Sana Shaikh", "Permanent", "Ophthalmology", "F"),
  rahul: d("Dr. Rahul Deshpande", "On-Call", "Orthopaedics", "M"),
  kavya: d("Dr. Kavya Reddy", "Permanent", "Dermatology", "F"),
} as const;

export const ORG = "Nila Health Clinics";
export const VIEWER = { name: "Riya Thomas", first: "Riya", initials: "RT", role: "HR Assistant" };
export const BRANCH = { short: "Edappally", code: "482913" };
export const TODAY = "Wed, 18 Nov 2026";
