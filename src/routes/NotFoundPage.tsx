import { useNavigate } from 'react-router-dom';
import { Button } from '@fluentui/react-components';
import { GridRegular, QuestionCircleRegular } from '@fluentui/react-icons';
import { EmptyState } from '../components/states';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <EmptyState
      icon={<QuestionCircleRegular />}
      title="We couldn’t find that page"
      action={
        <Button appearance="primary" icon={<GridRegular />} onClick={() => navigate('/sites')}>
          Go to your sites
        </Button>
      }
    >
      The link may be out of date, or the page may have moved.
    </EmptyState>
  );
}
