import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

export const formatDateTime = (value?: string | null): string => {
  if (!value) {
    return "—";
  }
  return dayjs(value).format("DD.MM.YYYY HH:mm");
};

export const fromNow = (value?: string | null): string => {
  if (!value) {
    return "никогда";
  }
  return dayjs(value).fromNow();
};
