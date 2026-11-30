export const addCalendarMonthsExact = (baseDate: Date, months: number): Date => {
    const result = new Date(baseDate.getTime());
    const targetMonth = result.getUTCMonth() + months;
    const originalDay = result.getUTCDate();

    result.setUTCMonth(targetMonth);

    if (result.getUTCDate() < originalDay) {
        result.setUTCDate(0);
    }

    return result;
};

export const getMonthsDiff = (startDate: Date | string, endDate: Date | string): number => {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end <= start) return 0;

    let months =
        (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
        (end.getUTCMonth() - start.getUTCMonth());

    const checkDate = addCalendarMonthsExact(start, months);
    if (end.getTime() < checkDate.getTime()) {
        months--;
    }

    return Math.max(0, months);
};