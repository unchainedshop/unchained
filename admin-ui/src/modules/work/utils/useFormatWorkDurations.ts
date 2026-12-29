import { formatDistanceToNowStrict, formatDuration } from 'date-fns';
import { useIntl } from 'react-intl';
import getDateFnsLocale from '../../common/utils/getDateFnsLocale';

const useFormatWorkDurations = () => {
  const { locale: uiLocale } = useIntl();
  const locale = getDateFnsLocale(uiLocale);

  const getScheduledTime = (time) => {
    if (!time) return null;
    const { scheduled, status, started } = time;
    if (status === 'FAILED' || status === 'SUCCESS' || status === 'DELETED')
      return null;
    const scheduledTime = new Date(scheduled).getTime();

    if (status === 'ALLOCATED' || (status === 'NEW' && !started)) {
      return formatDistanceToNowStrict(scheduledTime, {
        addSuffix: true,
        locale,
      });
    }
    return null;
  };

  const getDuration = (durations) => {
    if (!durations) return null;
    const { started, finished } = durations;
    const now = new Date().getTime();
    if (!started) return null;
    let durationInMS: number;
    if (!finished) {
      durationInMS = now - new Date(started).getTime();
    } else {
      durationInMS = new Date(finished).getTime() - new Date(started).getTime();
    }
    return formatDuration(
      {
        hours: Number(Math.floor(durationInMS / 1000 / 60 / 60) % 24),
        minutes: Number(Math.floor(durationInMS / 1000 / 60) % 60),
        seconds: Number(Math.ceil(durationInMS / 1000) % 60),
      },
      { zero: false, locale },
    );
  };

  return { getScheduledTime, getDuration };
};

export default useFormatWorkDurations;
