import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import AuthShowcase, { type ShowcaseContent } from '@/components/auth/AuthShowcase';

const CONTENT: ShowcaseContent = {
  headingTop: 'Track every bug,',
  headingAccent: 'ship with confidence.',
  description: 'Manage projects, build testing and development teams, and follow every bug from report to resolution.',
  windowLabel: 'WORKSPACE',
  stats: [
    { value: '8', label: 'Projects' },
    { value: '124', label: 'Bugs' },
    { value: '32', label: 'Members' },
  ],
  rows: [
    { label: 'Payment gateway timeout', badge: 'Critical' },
    { label: 'Report export fails', badge: 'In Progress' },
    { label: 'Login button misaligned', badge: 'Fixed' },
  ],
  features: [
    { icon: FolderOpenOutlinedIcon, title: 'Projects & Teams', hint: 'Stay organized' },
    { icon: BugReportOutlinedIcon, title: 'Bug Tracking', hint: 'Report to resolution' },
    { icon: GroupsOutlinedIcon, title: 'Team Collaboration', hint: 'Testers & developers' },
  ],
};

export default function TenantLoginShowcase() {
  return <AuthShowcase content={CONTENT} />;
}