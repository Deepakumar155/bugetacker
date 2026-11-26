'use client';

import { useMemo, useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import SearchIcon from '@mui/icons-material/Search';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import { formatRole, getInitials } from '@/lib/utils';
import type { Project, ProjectTeamItem } from '../../types/projects.types';
import { formatShortDate, KpiStatCard, SectionCard, StatusPill } from '../../utils/project-ui';
import {
  AddMembersModal,
  AssignTeamGroupModal,
  RemoveMemberDialog,
  RemoveTeamGroupDialog,
} from './TeamModals';

interface ProjectTeamTabProps {
  project: Project;
  members: TenantUser[];
  allUsers: TenantUser[];
  canManage?: boolean;
}

export default function ProjectTeamTab({ project, members, allUsers, canManage = false }: ProjectTeamTabProps) {
  const [subTab, setSubTab] = useState<'members' | 'groups'>('members');
  const [search, setSearch] = useState('');
  const [assignTeamOpen, setAssignTeamOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [removingMember, setRemovingMember] = useState<TenantUser | null>(null);
  const [removingTeam, setRemovingTeam] = useState<ProjectTeamItem | null>(null);

  const teamGroups = project.teams ?? [];
  const totalMemberCount = Math.max(members.length, project.membersCount ?? 0);

  const topRoles = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members) {
      const label = formatRole(m.role || 'member');
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2);
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        formatRole(m.role).toLowerCase().includes(q),
    );
  }, [members, search]);

  return (
    <Stack spacing={2.5}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiStatCard
          icon={<GroupsOutlinedIcon />}
          iconBg="rgba(91, 69, 245, 0.14)"
          iconColor="#5B45F5"
          value={totalMemberCount}
          label="Total Members"
        />
        <KpiStatCard
          icon={<GroupsOutlinedIcon />}
          iconBg="rgba(14, 165, 233, 0.14)"
          iconColor="#0EA5E9"
          value={teamGroups.length}
          label="Team Groups"
        />
        {topRoles.map(([roleName, count]) => (
          <KpiStatCard
            key={roleName}
            icon={<BadgeOutlinedIcon />}
            iconBg="rgba(16, 185, 129, 0.14)"
            iconColor="#10B981"
            value={count}
            label={roleName}
          />
        ))}
      </Box>

      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs
          value={subTab}
          onChange={(_, v) => setSubTab(v)}
          sx={{
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: 13.5 },
            '& .Mui-selected': { color: '#5B45F5' },
            '& .MuiTabs-indicator': { bgcolor: '#5B45F5' },
          }}
        >
          <Tab value="members" label={`Project Team (${members.length})`} />
          <Tab value="groups" label={`Team Groups (${teamGroups.length})`} />
        </Tabs>
      </Box>

      {subTab === 'members' ? (
        <SectionCard
          title="Assigned Members"
          action={
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ alignItems: 'center' }}>
              <TextField
                size="small"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member..."
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{ width: { xs: '100%', sm: 220 } }}
              />
              {canManage && (
                <>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<GroupsOutlinedIcon fontSize="small" />}
                    onClick={() => setAssignTeamOpen(true)}
                    sx={{ textTransform: 'none', borderRadius: '8px', whiteSpace: 'nowrap' }}
                  >
                    Assign Entire Team
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<PersonAddOutlinedIcon fontSize="small" />}
                    onClick={() => setAddMemberOpen(true)}
                    sx={{
                      textTransform: 'none',
                      borderRadius: '8px',
                      bgcolor: '#5B45F5',
                      '&:hover': { bgcolor: '#4B36E0' },
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Add Member
                  </Button>
                </>
              )}
            </Stack>
          }
        >
          {filteredMembers.length === 0 ? (
            <Typography sx={{ py: 4, textAlign: 'center', fontSize: 14, color: 'text.secondary' }}>
              {members.length === 0
                ? 'No individual team members assigned yet.'
                : 'No members match your search.'}
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, width: 48 }}>#</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Member</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Email</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Role</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                    {canManage && (
                      <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Actions</TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredMembers.map((member, idx) => (
                    <TableRow key={member.id} hover>
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                          <Avatar sx={{ width: 30, height: 30, fontSize: 11.5, bgcolor: '#5B45F5' }}>
                            {getInitials(member.name || member.email)}
                          </Avatar>
                          <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                            {member.name}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ fontSize: 13, color: 'text.secondary' }}>
                        {member.email}
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={formatRole(member.role)} sx={{ fontSize: 11.5 }} />
                      </TableCell>
                      <TableCell>
                        <StatusPill name={member.isActive ? 'Active' : 'Inactive'} />
                      </TableCell>
                      {canManage && (
                        <TableCell align="right">
                          <Tooltip title="Remove from project">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setRemovingMember(member)}
                            >
                              <DeleteOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </SectionCard>
      ) : (
        <SectionCard
          title="Assigned Team Groups"
          action={
            canManage ? (
              <Button
                size="small"
                variant="contained"
                startIcon={<GroupsOutlinedIcon fontSize="small" />}
                onClick={() => setAssignTeamOpen(true)}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  bgcolor: '#5B45F5',
                  '&:hover': { bgcolor: '#4B36E0' },
                }}
              >
                Assign Entire Team
              </Button>
            ) : undefined
          }
        >
          {teamGroups.length === 0 ? (
            <Typography sx={{ py: 4, textAlign: 'center', fontSize: 14, color: 'text.secondary' }}>
              No team groups assigned to this project yet.
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, width: 48 }}>#</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Team Name</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Description</TableCell>
                    <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Members</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Assigned On</TableCell>
                    {canManage && (
                      <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Actions</TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {teamGroups.map((team, idx) => (
                    <TableRow key={team.id || team.team_id} hover>
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{team.team_name}</TableCell>
                      <TableCell sx={{ color: 'text.secondary', maxWidth: 280 }}>
                        <Typography sx={{ fontSize: 13 }} noWrap>
                          {team.description || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="center">{team.members_count}</TableCell>
                      <TableCell sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                        {formatShortDate(team.assigned_date)}
                      </TableCell>
                      {canManage && (
                        <TableCell align="right">
                          <Tooltip title="Unassign team">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setRemovingTeam(team)}
                            >
                              <DeleteOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </SectionCard>
      )}

      <AssignTeamGroupModal
        open={assignTeamOpen}
        onClose={() => setAssignTeamOpen(false)}
        project={project}
      />
      <AddMembersModal
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        project={project}
        allUsers={allUsers}
      />
      <RemoveMemberDialog
        member={removingMember}
        onClose={() => setRemovingMember(null)}
        project={project}
      />
      <RemoveTeamGroupDialog
        teamItem={removingTeam}
        onClose={() => setRemovingTeam(null)}
        projectId={project.id}
      />
    </Stack>
  );
}
