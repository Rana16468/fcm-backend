function calculateSubscriptionPeriod(
  monthCount: number,
  startDate: Date = new Date()
) {
  const startOn = new Date(startDate);
  const monthsToAdd = Math.max(1, monthCount);

  const targetYear = startOn.getFullYear();
  const targetMonth = startOn.getMonth() + monthsToAdd;
  const originalDay = startOn.getDate();

  const lastDayOfTargetMonth = new Date(
    targetYear,
    targetMonth + 1,
    0
  ).getDate();

  const safeDay = Math.min(originalDay, lastDayOfTargetMonth);

  const endOn = new Date(
    targetYear,
    targetMonth,
    safeDay,
    startOn.getHours(),
    startOn.getMinutes(),
    startOn.getSeconds(),
    startOn.getMilliseconds()
  );

  return { startOn, endOn };
}


export default  calculateSubscriptionPeriod