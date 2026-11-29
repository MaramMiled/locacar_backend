import { countDays, startOfTodayUtc } from "../utils/dates.js";
import { statisticsRepository as repo } from "../repositories/statistics.repository.js";

export const statisticsService = {
  async general() {
    const today = startOfTodayUtc();

    // five independent queries: run them in parallel
    const [totalVehicles, availableVehicles, totalCustomers, totalReservations, ongoingReservations] =
      await Promise.all([
        repo.countVehicles(),
        repo.countVehicles({ isAvailable: true }),
        repo.countCustomers(),
        repo.countReservations(),
        repo.countReservations({
          status: "CONFIRMED",
          startDate: { lte: today },
          endDate: { gt: today },
        }),
      ]);

    return { totalVehicles, availableVehicles, totalCustomers, totalReservations, ongoingReservations };
  },

  async reservations({ year }) {
    const inYear = {
      startDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
    };
    const notCancelled = { ...inYear, status: { not: "CANCELLED" } };

    const [totalReservations, statusGroups, revenue, periods, topGroup] = await Promise.all([
      repo.countReservations(inYear),
      repo.countByStatus(inYear),
      repo.sumTotalPrice({ ...inYear, status: "COMPLETED" }),
      repo.findPeriods(notCancelled),
      repo.topVehicleGroup(notCancelled),
    ]);

    // all four statuses always present, even at 0
    const byStatus = { PENDING: 0, CONFIRMED: 0, CANCELLED: 0, COMPLETED: 0 };
    for (const group of statusGroups) byStatus[group.status] = group._count._all;

    const totalDays = periods.reduce((sum, p) => sum + countDays(p.startDate, p.endDate), 0);
    const averageDurationDays = periods.length
      ? Math.round((totalDays / periods.length) * 100) / 100
      : 0;

    // this one depends on the previous result, so it can't be in the Promise.all
    let mostReservedVehicle = null;
    if (topGroup.length > 0) {
      const vehicle = await repo.findVehicleSummary(topGroup[0].vehicleId);
      mostReservedVehicle = { ...vehicle, reservations: topGroup[0]._count._all };
    }

    return {
      year,
      totalReservations,
      byStatus,
      revenue: revenue._sum.totalPrice?.toNumber() ?? 0, // completed reservations only
      averageDurationDays,
      mostReservedVehicle,
    };
  },
};