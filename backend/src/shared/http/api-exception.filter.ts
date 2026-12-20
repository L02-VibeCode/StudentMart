import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { AuthError } from "../../modules/auth/business/auth-errors";
import { EmailAlreadyExistsError, RegistrationRateLimitedError, RegistrationUnavailableError } from "../../modules/accounts/business/registration-errors";

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    sendApiError(error, http.getRequest<FastifyRequest>(), http.getResponse<FastifyReply>());
  }
}

export function sendApiError(error: unknown, request: FastifyRequest, reply: FastifyReply): FastifyReply {
    let status = 500;
    let code = "INTERNAL_ERROR";
    let message = "Không thể xử lý yêu cầu.";
    let fields: Record<string, string> | undefined;
    if (error instanceof AuthError) {
      status = error.status;
      code = error.code;
      message = error.code === "VERSION_CONFLICT" ? "Listing changed; reload before applying edits."
        : error.code === "INVALID_TRANSITION" ? "This listing action is no longer allowed."
        : error.code === "INVALID_CURSOR" ? "Con trỏ phân trang không hợp lệ. Hãy tải lại từ trang đầu."
        : error.code === "IDEMPOTENCY_CONFLICT" ? "Idempotency-Key này đã được dùng cho nội dung khác."
        : error.code === "CATALOG_CODE_TAKEN" ? "Mã trường đã tồn tại."
        : error.code === "CATALOG_IN_USE" ? "Không thể xóa trường đang được hồ sơ sử dụng."
        : error.code === "OWN_LISTING" ? "Không thể liên hệ tin của chính bạn."
        : error.code === "LISTING_NOT_OPEN" ? "Tin không còn mở để bắt đầu hội thoại."
        : error.code === "CONVERSATION_READ_ONLY" ? "Hội thoại chỉ còn xem được."
        : error.code === "INTERACTION_BLOCKED" ? "Không thể liên hệ người dùng này."
        : error.code === "UNSUPPORTED_SCHOOL_DOMAIN" ? "Email này không thuộc miền trường được hỗ trợ."
        : error.code === "ALREADY_VERIFIED" ? "Email này đã được xác thực cho tài khoản của bạn."
        : error.code === "SCHOOL_EMAIL_IN_USE" ? "Email trường này đã được xác thực cho tài khoản khác."
        : error.code === "OTP_INVALID" ? "Mã xác thực không đúng."
        : error.code === "OTP_EXPIRED" ? "Mã xác thực đã hết hiệu lực. Hãy yêu cầu mã mới."
        : error.code === "EMAIL_DELIVERY_FAILED" ? "Chưa gửi được email. Vui lòng thử lại."
        : error.code === "CANNOT_TARGET_SELF" ? "Không thể thực hiện thao tác này với chính bạn."
        : error.code === "REPORT_ALREADY_PENDING" ? "Bạn đã gửi báo cáo khác cho mục này và đang chờ xem xét."
        : error.code === "NOT_FOUND" ? "Không tìm thấy dữ liệu."
        : error.code === "INVALID_CREDENTIALS" ? "Email hoặc mật khẩu không đúng."
        : error.code === "FORBIDDEN" ? "Tài khoản không được phép truy cập."
        : error.code === "RATE_LIMITED" ? "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau."
        : error.code === "SESSION_EXPIRED" ? "Phiên đăng nhập đã hết hạn." : "Không thể xác thực yêu cầu.";
      if (error.retryAfter !== undefined) reply.header("Retry-After", error.retryAfter);
    } else if (error instanceof ZodError) {
      status = 400;
      code = "VALIDATION_ERROR";
      message = "Thông tin chưa hợp lệ.";
      fields = {};
      for (const issue of error.issues) {
        const name = String(issue.path[0] ?? "body");
        fields[["email", "password", "displayName", "bio", "phoneNumber", "address", "declaredSchoolId", "areaId", "code", "name", "title", "description", "type", "categoryId", "mediaIds", "price", "budget", "condition", "exchangeWanted", "expectedVersion", "action", "cursor", "limit", "status", "listingId", "text", "seq", "before", "after", "challengeId", "targetType", "targetId", "reason", "accountId", "category", "unreadOnly", "notificationId"].includes(name) ? name : "body"] = "Thông tin chưa hợp lệ.";
      }
    } else if (error instanceof EmailAlreadyExistsError) {
      status = 409;
      code = "EMAIL_ALREADY_EXISTS";
      message = "Email đã được sử dụng.";
    } else if (error instanceof RegistrationRateLimitedError) {
      status = 429;
      code = "RATE_LIMITED";
      message = "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.";
      reply.header("Retry-After", error.retryAfter);
    } else if (error instanceof RegistrationUnavailableError) {
      status = 503;
      code = "SERVICE_UNAVAILABLE";
      message = "Dịch vụ tạm thời không khả dụng.";
    } else if (error instanceof HttpException) {
      status = error.getStatus();
      code = status === 400 ? "VALIDATION_ERROR"
        : status === 404 ? "NOT_FOUND"
        : status === 413 ? "PAYLOAD_TOO_LARGE"
        : status === 415 ? "UNSUPPORTED_MEDIA_TYPE" : "INTERNAL_ERROR";
    } else if (["FST_ERR_CTP_INVALID_JSON_BODY", "FST_ERR_CTP_EMPTY_JSON_BODY"].includes((error as { code?: string } | null)?.code ?? "")) {
      status = 400;
      code = "VALIDATION_ERROR";
    } else if (["FST_ERR_CTP_BODY_TOO_LARGE", "FST_REQ_FILE_TOO_LARGE"].includes((error as { code?: string } | null)?.code ?? "")) {
      status = 413;
      code = "PAYLOAD_TOO_LARGE";
    } else if (["FST_FILES_LIMIT", "FST_FIELDS_LIMIT", "FST_PARTS_LIMIT"].includes((error as {code?:string}|null)?.code ?? "")) {
      status=400; code="VALIDATION_ERROR";
    } else if ((error as { code?: string } | null)?.code === "FST_ERR_CTP_INVALID_MEDIA_TYPE") {
      status = 415;
      code = "UNSUPPORTED_MEDIA_TYPE";
    } else {
      const databaseCode = (error as { driverError?: { code?: string }; code?: string } | null)?.driverError?.code
        ?? (error as { code?: string } | null)?.code;
      if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "08000", "08003", "08006", "57P01", "53300"].includes(databaseCode ?? "")) {
        status = 503;
        code = "SERVICE_UNAVAILABLE";
      }
    }
    return reply.header("Cache-Control", "no-store").code(status).send({
      error: { code, message, ...(fields ? { fields } : {}), requestId: request.id },
    });
}
