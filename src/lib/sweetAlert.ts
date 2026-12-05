import Swal from "sweetalert2";

const BRAND_ORANGE = "#e85d04";
const DANGER_RED = "#dc2626";
const NEUTRAL_GRAY = "#6b7280";

/** Branded SweetAlert2 toast notification for non-blocking success/info feedback. */
export function swalToast(
  title: string,
  icon: "success" | "error" | "warning" | "info" = "success"
) {
  return Swal.fire({
    toast: true,
    position: "top-end",
    icon,
    title,
    showConfirmButton: false,
    timer: 3000,
    timerProgressBar: true,
  });
}

/** Success modal alert. */
export function swalSuccess(title: string, text?: string) {
  return Swal.fire({
    icon: "success",
    title,
    text,
    confirmButtonColor: BRAND_ORANGE,
    confirmButtonText: "OK",
  });
}

/** Validation warning modal alert. */
export function swalWarning(title: string, text?: string) {
  return Swal.fire({
    icon: "warning",
    title,
    text,
    confirmButtonColor: BRAND_ORANGE,
    confirmButtonText: "Got it",
  });
}

/** Error modal alert. */
export function swalError(title: string, text?: string) {
  return Swal.fire({
    icon: "error",
    title,
    text,
    confirmButtonColor: DANGER_RED,
    confirmButtonText: "Close",
  });
}

/** Informational modal alert. */
export function swalInfo(title: string, text?: string) {
  return Swal.fire({
    icon: "info",
    title,
    text,
    confirmButtonColor: BRAND_ORANGE,
    confirmButtonText: "OK",
  });
}

/** Async confirmation modal returning boolean (true if user confirmed). */
export async function swalConfirm(
  title: string,
  text?: string,
  confirmButtonText = "Yes, proceed",
  danger = false
): Promise<boolean> {
  const result = await Swal.fire({
    icon: danger ? "warning" : "question",
    title,
    text,
    showCancelButton: true,
    confirmButtonColor: danger ? DANGER_RED : BRAND_ORANGE,
    cancelButtonColor: NEUTRAL_GRAY,
    confirmButtonText,
    cancelButtonText: "Cancel",
    reverseButtons: true,
  });
  return result.isConfirmed;
}

/** Destructive delete confirmation dialog. */
export function swalConfirmDelete(entityLabel: string, detail?: string): Promise<boolean> {
  return swalConfirm(
    `Delete ${entityLabel}?`,
    detail || "This action cannot be undone.",
    "Yes, delete it",
    true
  );
}
