import { NotificationData, normalizePath } from "../..";
import { compareNotificationsForBatch } from "./compareNotificationsForBatch";
import { mergeNotificationsForSameItem } from "./mergeNotificationsForSameItem";

const debounceTimeInMillis = 200;

/**
 * Collects notifications and sends them as one sorted batch, as soon as no new notification was added for a short time.
 * Notifications of the same type for the same path are merged.
 */
export class NotificationBatcher<T> {
    constructor(
        private readonly sendBatch: (batch: NotificationData<T>[]) => void,
    ) {}

    private batch: NotificationData<T>[] = [];
    private sendTimer: NodeJS.Timeout | undefined = undefined;

    public add(notification: NotificationData<T>) {
        const {
            data: { item },
            updateType,
        } = notification;
        const path = item.getPath();

        const indexOfPendingNotification = this.batch.findIndex(
            ({ data: { item: i }, updateType: type }) =>
                normalizePath(i.getPath()) == normalizePath(path) &&
                type == updateType,
        );

        if (indexOfPendingNotification >= 0) {
            // Nothing is lost by merging: The newer notification refers to the item that is currently registered in the cache.
            this.batch[indexOfPendingNotification] =
                mergeNotificationsForSameItem(
                    this.batch[indexOfPendingNotification],
                    notification,
                );
            return;
        }

        this.batch.push(notification);
        this.resetSendTimer();
    }

    /** Sends the pending notifications right away. Does nothing if there are none. */
    public flush() {
        this.clearSendTimer();

        if (this.batch.length > 0) {
            this.send();
        }
    }

    /** Discards the pending notifications. */
    public dispose() {
        this.clearSendTimer();
        this.batch.splice(0);
    }

    private send() {
        this.sendBatch(this.batch.splice(0).sort(compareNotificationsForBatch));
    }

    private clearSendTimer() {
        if (this.sendTimer) {
            clearTimeout(this.sendTimer);
            // A cleared timer cannot be restarted.
            this.sendTimer = undefined;
        }
    }

    private resetSendTimer() {
        if (this.sendTimer) {
            // This also restarts a timer that has already fired.
            this.sendTimer.refresh();
        } else {
            this.sendTimer = setTimeout(
                () => this.send(),
                debounceTimeInMillis,
            );
        }
    }
}
