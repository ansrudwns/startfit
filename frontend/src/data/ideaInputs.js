import { interview, registrationPayload } from "./interview";
import { blankDraft } from "./preview";

export function restoreInputs(title, source) {
  const fields = blankDraft();
  for (const key of Object.keys(fields)) {
    if (key in source) fields[key] = source[key] ?? fields[key];
  }
  fields.title = title;
  const answers = source.supplemental_inputs?.responses || {};
  fields.mvp_answer =
    answers.has_mvp?.answer_status ||
    (fields.has_mvp === true
      ? "ANSWERED"
      : fields.has_mvp === false
        ? "NONE"
        : "UNANSWERED");
  fields.funding_answer =
    answers.has_funding_need?.selected_option ||
    (fields.has_funding_need === true
      ? "NEEDED"
      : fields.has_funding_need === false
        ? "COVERED"
        : "COST_NOT_ESTIMATED");
  return fields;
}

export function snapshot(
  draft,
  answered,
  prompts,
  previous = {},
  summary = "",
) {
  const { title, supplemental_inputs, ...inputs } = registrationPayload(draft);
  const responses = { ...previous.responses, ...supplemental_inputs.responses };
  const messages = [];
  const lines = [];
  for (const field of interview) {
    if (!answered.has(field.key)) {
      const key =
        { mvp_answer: "has_mvp", funding_answer: "has_funding_need" }[
          field.key
        ] || field.key;
      delete inputs[key];
      delete responses[key];
      continue;
    }
    const value =
      field.choices?.[draft[field.key]] || draft[field.key] || "건너뜀";
    if (field.key !== "solution_summary")
      messages.push({
        role: "assistant",
        content: prompts[field.key] || field.question,
      });
    messages.push({ role: "user", content: value });
    lines.push(field.label + " · " + value);
  }
  inputs.supplemental_inputs = { ...previous, responses };
  return {
    title,
    inputs,
    conversation: {
      messages,
      summary: [summary, ...lines].filter(Boolean).join("\n"),
    },
  };
}

export function command(text) {
  if (
    !/(수정|변경|바꿔|고쳐|삭제|지워)(할래|하고 싶어|해|해줘|해 줘|줘|주세요| 주세요|줄래)?[.!?]?$/.test(
      text,
    )
  )
    return;
  const patterns = [
    /설명|솔루션/,
    /제목|이름/,
    /고객|타깃|타겟/,
    /문제|불편/,
    /기술|기능/,
    /수익|과금/,
    /단계/,
    /MVP|시제품/i,
    /자금|예산|비용/,
  ];
  const matches = patterns.flatMap((pattern, index) =>
    pattern.test(text) ? [index] : [],
  );
  if (!matches.length && !/답변|대답|이전|항목|내용/.test(text)) return;
  return {
    index: matches.length === 1 ? matches[0] : -1,
    remove: /삭제|지워/.test(text),
  };
}
