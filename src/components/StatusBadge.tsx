import { Badge } from '@fluentui/react-components';
import { CheckmarkCircleRegular, EditRegular } from '@fluentui/react-icons';
import type { SiteStatus } from '../types/domain';

export function StatusBadge({ status }: { status: SiteStatus }) {
  return status === 'published' ? (
    <Badge appearance="tint" color="success" icon={<CheckmarkCircleRegular />}>
      Published
    </Badge>
  ) : (
    <Badge appearance="tint" color="warning" icon={<EditRegular />}>
      Draft
    </Badge>
  );
}
