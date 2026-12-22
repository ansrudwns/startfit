export function interviewFailureMessage(error) {
  const keep = "입력은 남겨두었으니 다시 보내주세요.";
  const status = error.response?.status;
  if (status === 429)
    return "잠시 요청이 많아 답변 처리를 멈췄어요. 입력은 남겨두었으니 잠시 후 다시 보내주세요.";
  if (status === 401 || status === 403)
    return "로그인 상태를 확인하지 못했어요. 입력을 유지했으니 로그인 상태를 확인해주세요.";
  if (status === 400)
    return "입력 내용을 서버로 전달하는 과정에서 오류가 생겼어요. " + keep;
  if (error.code === "INTERVIEW_INVALID_RESPONSE")
    return "AI가 보낸 답변 형식을 처리하지 못했어요. " + keep;
  if (status === 503)
    return (
      (error.response?.data?.error?.reason === "INVALID_RESPONSE"
        ? "AI가 보낸 답변 형식을 처리하지 못했어요. "
        : "AI 답변을 받아 처리하지 못했어요. ") + keep
    );
  if (status) return "서버에서 답변을 처리하다 오류가 발생했어요. " + keep;
  if (["ECONNABORTED", "ETIMEDOUT"].includes(error.code))
    return "답변을 기다리는 시간이 길어 처리를 멈췄어요. " + keep;
  if (error.request) return "서버에 연결하지 못했어요. " + keep;
  return "답변을 화면에 반영하다 오류가 발생했어요. " + keep;
}
