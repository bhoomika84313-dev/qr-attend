import { FormEvent, useState } from "react";
import type { ClassPayload, ClassSummary } from "../types";

interface Props {
  initial?: ClassSummary;
  submitLabel: string;
  onSubmit: (payload: ClassPayload) => Promise<void>;
  onCancel?: () => void;
}

export default function ClassForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? "");
  const [department, setDepartment] = useState(initial?.department ?? "");
  const [semester, setSemester] = useState(initial ? String(initial.semester) : "");
  const [section, setSection] = useState(initial?.section ?? "");
  const [radius, setRadius] = useState(initial ? String(initial.radius_m) : "100");
  const [latitude, setLatitude] = useState(initial?.latitude != null ? String(initial.latitude) : "");
  const [longitude, setLongitude] = useState(initial?.longitude != null ? String(initial.longitude) : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);

  function useMyLocation() {
    setError("");
    if (!navigator.geolocation) {
      setError("This browser does not support location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setError("Could not get your location. Allow location access in the browser, or type the coordinates.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Class name is required.");
    if (!department.trim()) return setError("Department is required.");
    if (!semester) return setError("Select a semester.");
    if (!section.trim()) return setError("Section is required.");
    const radiusNum = Number(radius);
    if (!Number.isFinite(radiusNum) || radiusNum < 20 || radiusNum > 1000) {
      return setError("Radius must be between 20 and 1000 metres.");
    }
    const hasLat = latitude.trim() !== "";
    const hasLng = longitude.trim() !== "";
    if (hasLat !== hasLng) return setError("Enter both latitude and longitude, or leave both empty.");
    const lat = hasLat ? Number(latitude) : null;
    const lng = hasLng ? Number(longitude) : null;
    if ((lat !== null && !Number.isFinite(lat)) || (lng !== null && !Number.isFinite(lng))) {
      return setError("Latitude and longitude must be numbers.");
    }

    setBusy(true);
    try {
      await onSubmit({
        name: name.trim(),
        department: department.trim(),
        semester: Number(semester),
        section: section.trim(),
        radius_m: Math.round(radiusNum),
        latitude: lat,
        longitude: lng,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="cf-name">Class name</label>
          <input id="cf-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: 5th Sem ISE A" />
        </div>
        <div className="form-field">
          <label htmlFor="cf-dept">Department</label>
          <input id="cf-dept" className="input" value={department} onChange={(e) => setDepartment(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="cf-sem">Semester</label>
          <select id="cf-sem" className="input" value={semester} onChange={(e) => setSemester(e.target.value)}>
            <option value="">Select semester</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="cf-sec">Section</label>
          <input id="cf-sec" className="input" value={section} onChange={(e) => setSection(e.target.value)} />
        </div>
      </div>

      <fieldset className="location-box">
        <legend>Classroom location (optional)</legend>
        <p className="hint">Used later to check that students are inside the classroom when they mark attendance.</p>
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="cf-lat">Latitude</label>
            <input id="cf-lat" className="input" inputMode="decimal" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="cf-lng">Longitude</label>
            <input id="cf-lng" className="input" inputMode="decimal" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="cf-rad">Allowed radius (metres)</label>
            <input id="cf-rad" className="input" inputMode="numeric" value={radius} onChange={(e) => setRadius(e.target.value)} />
          </div>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={useMyLocation} disabled={locating}>
          {locating ? "Getting location..." : "Use my current location"}
        </button>
      </fieldset>

      {error && <div className="notice notice-error">{error}</div>}
      <div className="action-row form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Saving..." : submitLabel}</button>
        {onCancel && <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
