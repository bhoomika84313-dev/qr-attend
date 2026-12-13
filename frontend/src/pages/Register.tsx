import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { Role } from "../auth";
import PasswordInput from "../components/PasswordInput";

interface FormState {
  full_name: string;
  id_value: string;
  email: string;
  phone: string;
  department: string;
  semester: string;
  section: string;
  password: string;
  confirm_password: string;
}

const empty: FormState = {
  full_name: "",
  id_value: "",
  email: "",
  phone: "",
  department: "",
  semester: "",
  section: "",
  password: "",
  confirm_password: "",
};

function validate(role: Role, f: FormState): string {
  if (!f.full_name.trim()) return "Full name is required.";
  if (!f.id_value.trim()) return role === "teacher" ? "Teacher ID is required." : "USN / Student ID is required.";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return "Enter a valid email address.";
  if (!/^\+?[0-9]{10,13}$/.test(f.phone.replace(/[\s-]/g, ""))) return "Enter a valid phone number (10 to 13 digits).";
  if (!f.department.trim()) return "Department is required.";
  if (role === "student") {
    if (!f.semester) return "Select your semester.";
    if (!f.section.trim()) return "Section is required.";
  }
  if (f.password.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) return "Password must contain at least one letter and one number.";
  if (f.password !== f.confirm_password) return "Password and confirm password do not match.";
  return "";
}

export default function Register() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const role: Role = params.get("role") === "teacher" ? "teacher" : "student";

  const [form, setForm] = useState<FormState>(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function set<K extends keyof FormState>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function chooseRole(next: Role) {
    setParams({ role: next });
    setError("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = validate(role, form);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setBusy(true);

    const common = {
      full_name: form.full_name,
      email: form.email,
      phone: form.phone,
      department: form.department,
      password: form.password,
      confirm_password: form.confirm_password,
    };
    const body =
      role === "teacher"
        ? { ...common, teacher_id: form.id_value }
        : { ...common, usn: form.id_value, semester: Number(form.semester), section: form.section };

    try {
      const result = await api<{ verification_required: boolean }>(`/api/auth/register/${role}`, { body, auth: false });
      navigate("/login", { state: { registered: true, verification: result.verification_required, role } });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="card auth-card wide">
        <h1>Create your account</h1>
        <p className="muted">Register once. Next time, just log in.</p>

        <div className="segmented" role="tablist" aria-label="Account type">
          <button type="button" className={role === "student" ? "seg active" : "seg"} onClick={() => chooseRole("student")}>Student</button>
          <button type="button" className={role === "teacher" ? "seg active" : "seg"} onClick={() => chooseRole("teacher")}>Teacher</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="full_name">Full name</label>
              <input id="full_name" className="input" value={form.full_name} onChange={(e) => set("full_name", e.target.value)} autoComplete="name" />
            </div>
            <div className="form-field">
              <label htmlFor="id_value">{role === "teacher" ? "Teacher ID" : "USN / Student ID"}</label>
              <input id="id_value" className="input" value={form.id_value} onChange={(e) => set("id_value", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="email">Email address</label>
              <input id="email" className="input" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" />
            </div>
            <div className="form-field">
              <label htmlFor="phone">Phone number</label>
              <input id="phone" className="input" type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" />
            </div>
            <div className="form-field">
              <label htmlFor="department">Department</label>
              <input id="department" className="input" list="departments" value={form.department} onChange={(e) => set("department", e.target.value)} />
              <datalist id="departments">
                <option value="Computer Science and Engineering" />
                <option value="Information Science and Engineering" />
                <option value="Electronics and Communication Engineering" />
                <option value="Electrical and Electronics Engineering" />
                <option value="Mechanical Engineering" />
                <option value="Civil Engineering" />
              </datalist>
            </div>
            {role === "student" && (
              <>
                <div className="form-field">
                  <label htmlFor="semester">Semester</label>
                  <select id="semester" className="input" value={form.semester} onChange={(e) => set("semester", e.target.value)}>
                    <option value="">Select semester</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="section">Section</label>
                  <input id="section" className="input" value={form.section} onChange={(e) => set("section", e.target.value)} placeholder="For example: A" />
                </div>
              </>
            )}
            <div className="form-field">
              <label htmlFor="password">Password</label>
              <PasswordInput id="password" value={form.password} onChange={(v) => set("password", v)} autoComplete="new-password" />
              <small className="hint">At least 8 characters, with a letter and a number.</small>
            </div>
            <div className="form-field">
              <label htmlFor="confirm_password">Confirm password</label>
              <PasswordInput id="confirm_password" value={form.confirm_password} onChange={(v) => set("confirm_password", v)} autoComplete="new-password" />
            </div>
          </div>

          {error && <div className="notice notice-error">{error}</div>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? "Creating account..." : `Register as ${role === "teacher" ? "Teacher" : "Student"}`}
          </button>
        </form>

        <p className="center-text switch-text">
          Already registered? <Link to="/login">Login</Link>
        </p>
      </div>
    </div>
  );
}
