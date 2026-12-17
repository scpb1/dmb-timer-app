import type { UserRecord } from './store';

export type DatedUser = UserRecord & {
  enlistmentDate: string;
  demobilizationDate: string;
};

export function hasServiceDates(user: UserRecord | undefined): user is DatedUser {
  return Boolean(user?.enlistmentDate && user.demobilizationDate);
}
