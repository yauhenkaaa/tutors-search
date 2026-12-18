export function buildStudentProfilePayload(values) {
  const source = values || {};
  return {
    full_name: String(source.full_name ?? '').trim(),
    phone: source.phone ? String(source.phone).trim() : null,
    goals: source.goals ? String(source.goals).trim() : null,
    study_level: source.study_level ? String(source.study_level).trim() : null,
  };
}

export function studentFormState(initial) {
  const source = initial || {};
  return {
    full_name: source.full_name ?? '',
    phone: source.phone ?? '',
    goals: source.goals ?? '',
    study_level: source.study_level ?? '',
  };
}
