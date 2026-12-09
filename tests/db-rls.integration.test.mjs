/**
 * Tier 2 Database-Level RLS & Trigger Integration Tests
 *
 * Runs against a real Supabase PostgreSQL instance after applying the Phase 2 migration
 * (`supabase/migrations/20261126_phase2_projects_members_rls.sql`).
 * Skipped during offline `npm test` unless RUN_DB_TESTS=1 is explicitly provided.
 *
 * Required environment variables when RUN_DB_TESTS=1:
 *   - NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL)
 *   - NEXT_PUBLIC_SUPABASE_ANON_KEY (or SUPABASE_ANON_KEY)
 *   - SUPABASE_SERVICE_ROLE_KEY (used strictly for test user setup, migration checks, and cleanup)
 *
 * Optional environment variables for verifying a pre-existing user's migrated tasks:
 *   - PRE_MIGRATION_USER_EMAIL
 *   - PRE_MIGRATION_USER_PASSWORD
 */

import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const SHOULD_RUN = process.env.RUN_DB_TESTS === '1';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PRE_MIGRATION_USER_EMAIL = process.env.PRE_MIGRATION_USER_EMAIL;
const PRE_MIGRATION_USER_PASSWORD = process.env.PRE_MIGRATION_USER_PASSWORD;

function makeRunId() {
  return crypto.randomUUID().slice(0, 8);
}

async function createAuthedUserClient(adminClient, email, fullName, cleanupUserIds) {
  const password = `Tm!${crypto.randomUUID()}Aa1`;
  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      display_name: fullName,
    },
  });

  // Register user ID for cleanup immediately if creation succeeded, before any assertion
  if (created?.user?.id) {
    cleanupUserIds.push(created.user.id);
  }

  assert.equal(createError, null, `Failed creating test user ${email}`);
  assert.ok(created?.user?.id, `Missing created user ID for ${email}`);

  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: signInData, error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  assert.equal(signInError, null, `Failed signing in test user ${email}`);
  assert.ok(signInData?.session?.access_token, `Missing access token for ${email}`);

  return {
    id: created.user.id,
    email,
    fullName,
    client,
  };
}

async function inviteAndAccept(inviterClient, inviteeClient, projectId, inviteeEmail, role = 'member') {
  const { error: inviteErr } = await inviterClient.rpc('add_project_member_by_email', {
    p_project_id: projectId,
    p_email: inviteeEmail,
    p_role: role,
  });
  assert.equal(inviteErr, null);

  const { data: pendingInv, error: fetchInvErr } = await inviteeClient
    .from('project_invitations')
    .select('id, project_id, role, status')
    .eq('project_id', projectId)
    .eq('status', 'pending')
    .single();
  assert.equal(fetchInvErr, null);
  assert.equal(pendingInv.role, role);

  const { data: accepted, error: acceptErr } = await inviteeClient.rpc(
    'respond_to_project_invitation',
    {
      p_invitation_id: pendingInv.id,
      p_accept: true,
    }
  );
  assert.equal(acceptErr, null);
  assert.equal(accepted[0].status, 'accepted');
  return pendingInv.id;
}

describe(
  'Tier 2: Supabase PostgreSQL RLS & Trigger Integration Tests',
  { skip: !SHOULD_RUN },
  () => {
    let adminClient;
    let owner;
    let adminMember;
    let activeMember;
    let inactiveMember;
    let outsider;

    let sharedProjectId;
    let ownerTaskId;
    let memberTaskId;
    let deletableTaskId;
    const createdUserIds = [];
    const createdProjectIds = [];

    before(async () => {
      if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SERVICE_ROLE_KEY) {
        throw new Error(
          'RUN_DB_TESTS=1 requires NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY'
        );
      }

      adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const runId = makeRunId();
      owner = await createAuthedUserClient(
        adminClient,
        `tm-owner-${runId}@example.test`,
        'Project Owner',
        createdUserIds
      );
      adminMember = await createAuthedUserClient(
        adminClient,
        `tm-admin-${runId}@example.test`,
        'Project Admin',
        createdUserIds
      );
      activeMember = await createAuthedUserClient(
        adminClient,
        `tm-member-${runId}@example.test`,
        'Active Member',
        createdUserIds
      );
      inactiveMember = await createAuthedUserClient(
        adminClient,
        `tm-inactive-${runId}@example.test`,
        'Inactive Member',
        createdUserIds
      );
      outsider = await createAuthedUserClient(
        adminClient,
        `tm-outsider-${runId}@example.test`,
        'Outsider User',
        createdUserIds
      );

      // Owner creates a collaborative project and registers it immediately for cleanup
      const { data: project, error: projectErr } = await owner.client
        .from('projects')
        .insert({
          owner_id: owner.id,
          name: `RLS Suite Project ${runId}`,
          description: 'Integration test project',
          status: 'active',
        })
        .select()
        .single();

      if (project?.id) {
        sharedProjectId = project.id;
        createdProjectIds.push(sharedProjectId);
      }
      assert.equal(projectErr, null);
      assert.ok(sharedProjectId);

      // Enroll admin, active member, and inactive member via explicit invitation acceptance
      await inviteAndAccept(owner.client, adminMember.client, sharedProjectId, adminMember.email, 'admin');
      await inviteAndAccept(owner.client, activeMember.client, sharedProjectId, activeMember.email, 'member');
      await inviteAndAccept(
        owner.client,
        inactiveMember.client,
        sharedProjectId,
        inactiveMember.email,
        'member'
      );

      const { error: deactivateErr } = await owner.client
        .from('project_members')
        .update({ status: 'inactive' })
        .eq('project_id', sharedProjectId)
        .eq('user_id', inactiveMember.id);
      assert.equal(deactivateErr, null);

      // Seed collaborative tasks owned by owner and activeMember
      const { data: oTask, error: oTaskErr } = await owner.client
        .from('tasks')
        .insert({
          user_id: owner.id,
          project_id: sharedProjectId,
          assignee_id: activeMember.id,
          title: 'Owner Collaborative Task',
          status: 'todo',
          priority: 'high',
        })
        .select()
        .single();
      assert.equal(oTaskErr, null);
      ownerTaskId = oTask.id;

      const { data: mTask, error: mTaskErr } = await activeMember.client
        .from('tasks')
        .insert({
          user_id: activeMember.id,
          project_id: sharedProjectId,
          assignee_id: owner.id,
          title: 'Member Collaborative Task',
          status: 'in_progress',
          priority: 'medium',
        })
        .select()
        .single();
      assert.equal(mTaskErr, null);
      memberTaskId = mTask.id;

      const { data: dTask, error: dTaskErr } = await activeMember.client
        .from('tasks')
        .insert({
          user_id: activeMember.id,
          project_id: sharedProjectId,
          title: 'Task for Admin Deletion Test',
          status: 'todo',
          priority: 'low',
        })
        .select()
        .single();
      assert.equal(dTaskErr, null);
      deletableTaskId = dTask.id;
    });

    after(async () => {
      if (!adminClient) return;

      // Clean up projects first (cascades tasks/memberships), then auth users (cascades profiles)
      for (const projectId of [...createdProjectIds].reverse()) {
        try {
          await adminClient.from('projects').delete().eq('id', projectId);
        } catch (err) {
          console.error(`Cleanup warning (project ${projectId}):`, err?.message || err);
        }
      }

      for (const userId of [...createdUserIds].reverse()) {
        try {
          await adminClient.auth.admin.deleteUser(userId);
        } catch (err) {
          console.error(`Cleanup warning (user ${userId}):`, err?.message || err);
        }
      }
    });

    test('Group 1: Cross-user isolation & active-member collaborative visibility (SELECT)', async () => {
      const { data: memberProjects, error: mpErr } = await activeMember.client
        .from('projects')
        .select('id')
        .eq('id', sharedProjectId);
      assert.equal(mpErr, null);
      assert.equal(memberProjects.length, 1);

      const { data: memberTasks, error: mtErr } = await activeMember.client
        .from('tasks')
        .select('id, user_id')
        .eq('project_id', sharedProjectId);
      assert.equal(mtErr, null);
      assert.ok(memberTasks.some((t) => t.id === ownerTaskId && t.user_id === owner.id));
      assert.ok(memberTasks.some((t) => t.id === memberTaskId && t.user_id === activeMember.id));

      // Without project filter, RLS determines all accessible tasks
      const { data: allForMember, error: allErr } = await activeMember.client
        .from('tasks')
        .select('id, project_id');
      assert.equal(allErr, null);
      assert.ok(allForMember.some((t) => t.project_id === sharedProjectId));

      // RLS-denied SELECTs return 0 rows with null error
      const { data: outsiderProjects, error: opErr } = await outsider.client
        .from('projects')
        .select('id')
        .eq('id', sharedProjectId);
      assert.equal(opErr, null);
      assert.equal(outsiderProjects.length, 0);

      const { data: outsiderRoster, error: orErr } = await outsider.client
        .from('project_members')
        .select('id')
        .eq('project_id', sharedProjectId);
      assert.equal(orErr, null);
      assert.equal(outsiderRoster.length, 0);

      const { data: outsiderTasks, error: otErr } = await outsider.client
        .from('tasks')
        .select('id')
        .eq('project_id', sharedProjectId);
      assert.equal(otErr, null);
      assert.equal(outsiderTasks.length, 0);

      const { data: inactiveTasks, error: itErr } = await inactiveMember.client
        .from('tasks')
        .select('id')
        .eq('project_id', sharedProjectId);
      assert.equal(itErr, null);
      assert.equal(inactiveTasks.length, 0);
    });

    test('Group 2: Task creator attribution preservation & user_id immutability', async () => {
      const { data: edited, error: editErr } = await owner.client
        .from('tasks')
        .update({ title: 'Owner Edited Member Task' })
        .eq('id', memberTaskId)
        .select('id, user_id, title')
        .single();
      assert.equal(editErr, null);
      assert.equal(edited.user_id, activeMember.id);
      assert.equal(edited.title, 'Owner Edited Member Task');

      // Spoofing another user_id on INSERT violates RLS WITH CHECK (42501)
      const { error: spoofInsertErr } = await activeMember.client.from('tasks').insert({
        user_id: owner.id,
        project_id: sharedProjectId,
        title: 'Spoofed Creator Task',
      });
      assert.ok(spoofInsertErr, 'INSERT with mismatched user_id must fail');
      assert.equal(spoofInsertErr.code, '42501');

      // Mutating tasks.user_id on UPDATE is rejected by validate_task_integrity (42501)
      const { error: mutateCreatorErr } = await owner.client
        .from('tasks')
        .update({ user_id: owner.id })
        .eq('id', memberTaskId);
      assert.ok(mutateCreatorErr, 'UPDATE changing tasks.user_id must fail');
      assert.equal(mutateCreatorErr.code, '42501');
    });

    test('Group 3: Role-based permissions, owner protection & admin promotion denial', async () => {
      // Regular active member cannot delete tasks -> RLS USING yields 0 deleted rows, null error
      const { data: memberDelRows, error: memberDelErr } = await activeMember.client
        .from('tasks')
        .delete()
        .eq('id', deletableTaskId)
        .select('id');
      assert.equal(memberDelErr, null);
      assert.equal(memberDelRows.length, 0);

      // Admin CAN delete tasks
      const { data: adminDelRows, error: adminDelErr } = await adminMember.client
        .from('tasks')
        .delete()
        .eq('id', deletableTaskId)
        .select('id');
      assert.equal(adminDelErr, null);
      assert.equal(adminDelRows.length, 1);

      // Admin CANNOT update project metadata/status or delete project -> RLS USING yields 0 rows
      const { data: adminProjUpd, error: adminProjUpdErr } = await adminMember.client
        .from('projects')
        .update({ status: 'archived' })
        .eq('id', sharedProjectId)
        .select('id');
      assert.equal(adminProjUpdErr, null);
      assert.equal(adminProjUpd.length, 0);

      const { data: adminProjDel, error: adminProjDelErr } = await adminMember.client
        .from('projects')
        .delete()
        .eq('id', sharedProjectId)
        .select('id');
      assert.equal(adminProjDelErr, null);
      assert.equal(adminProjDel.length, 0);

      // Explicit owner protection: Admin cannot change owner's role or remove owner (0 rows via RLS)
      const { data: ownerDemoteRows, error: ownerDemoteErr } = await adminMember.client
        .from('project_members')
        .update({ role: 'member' })
        .eq('project_id', sharedProjectId)
        .eq('user_id', owner.id)
        .select('id');
      assert.equal(ownerDemoteErr, null);
      assert.equal(ownerDemoteRows.length, 0);

      const { data: ownerRowDel, error: ownerRowDelErr } = await adminMember.client
        .from('project_members')
        .delete()
        .eq('project_id', sharedProjectId)
        .eq('user_id', owner.id)
        .select('id');
      assert.equal(ownerRowDelErr, null);
      assert.equal(ownerRowDel.length, 0);

      // Trigger-level owner protection also rejects privileged direct mutation/removal (42501)
      const { error: directDemoteOwnerErr } = await adminClient
        .from('project_members')
        .update({ role: 'member' })
        .eq('project_id', sharedProjectId)
        .eq('user_id', owner.id);
      assert.ok(directDemoteOwnerErr);
      assert.equal(directDemoteOwnerErr.code, '42501');

      const { error: directDeleteOwnerErr } = await adminClient
        .from('project_members')
        .delete()
        .eq('project_id', sharedProjectId)
        .eq('user_id', owner.id);
      assert.ok(directDeleteOwnerErr);
      assert.equal(directDeleteOwnerErr.code, '42501');

      // Verify owner's membership remains active with 'owner' role
      const { data: verifiedOwnerRow, error: verifyOwnerErr } = await owner.client
        .from('project_members')
        .select('role, status')
        .eq('project_id', sharedProjectId)
        .eq('user_id', owner.id)
        .single();
      assert.equal(verifyOwnerErr, null);
      assert.equal(verifiedOwnerRow.role, 'owner');
      assert.equal(verifiedOwnerRow.status, 'active');

      // Admin CANNOT promote an existing member to admin (WITH CHECK violation -> 42501)
      const { error: promoteMemberErr } = await adminMember.client
        .from('project_members')
        .update({ role: 'admin' })
        .eq('project_id', sharedProjectId)
        .eq('user_id', activeMember.id);
      assert.ok(promoteMemberErr, 'Admin promoting member to admin must fail');
      assert.equal(promoteMemberErr.code, '42501');

      const { error: rpcPromoteMemberErr } = await adminMember.client.rpc(
        'add_project_member_by_email',
        {
          p_project_id: sharedProjectId,
          p_email: activeMember.email,
          p_role: 'admin',
        }
      );
      assert.ok(rpcPromoteMemberErr, 'Admin promoting existing member via RPC must fail');
      assert.equal(rpcPromoteMemberErr.code, '42501');

      const { data: verifyMemberRole, error: verifyMemberErr } = await owner.client
        .from('project_members')
        .select('role')
        .eq('project_id', sharedProjectId)
        .eq('user_id', activeMember.id)
        .single();
      assert.equal(verifyMemberErr, null);
      assert.equal(verifyMemberRole.role, 'member');

      // Inactive member cannot insert (42501) or update (0 rows) tasks
      const { error: inactiveInsertErr } = await inactiveMember.client.from('tasks').insert({
        user_id: inactiveMember.id,
        project_id: sharedProjectId,
        title: 'Inactive Should Fail',
      });
      assert.ok(inactiveInsertErr);
      assert.equal(inactiveInsertErr.code, '42501');

      const { data: inactiveUpdRows, error: inactiveUpdErr } = await inactiveMember.client
        .from('tasks')
        .update({ title: 'Inactive Edit' })
        .eq('id', ownerTaskId)
        .select('id');
      assert.equal(inactiveUpdErr, null);
      assert.equal(inactiveUpdRows.length, 0);

      // Owner CAN update project status independently of task statuses
      try {
        const { data: completedProj, error: compErr } = await owner.client
          .from('projects')
          .update({ status: 'completed' })
          .eq('id', sharedProjectId)
          .select('id, status')
          .single();
        assert.equal(compErr, null);
        assert.equal(completedProj.status, 'completed');
      } finally {
        await owner.client.from('projects').update({ status: 'active' }).eq('id', sharedProjectId);
      }
    });

    test('Group 4: Unauthorized assignee rejection & cleanup on both deactivation and removal', async () => {
      // Assigning to outsider or inactive member fails with constraint violation (23514)
      const { error: outsiderInsertErr } = await owner.client.from('tasks').insert({
        user_id: owner.id,
        project_id: sharedProjectId,
        assignee_id: outsider.id,
        title: 'Bad Outsider Assignee',
      });
      assert.ok(outsiderInsertErr);
      assert.equal(outsiderInsertErr.code, '23514');

      const { error: inactiveAssignInsertErr } = await owner.client.from('tasks').insert({
        user_id: owner.id,
        project_id: sharedProjectId,
        assignee_id: inactiveMember.id,
        title: 'Bad Inactive Assignee',
      });
      assert.ok(inactiveAssignInsertErr);
      assert.equal(inactiveAssignInsertErr.code, '23514');

      const { error: outsiderUpdateErr } = await owner.client
        .from('tasks')
        .update({ assignee_id: outsider.id })
        .eq('id', ownerTaskId);
      assert.ok(outsiderUpdateErr);
      assert.equal(outsiderUpdateErr.code, '23514');

      // Invalid status check constraint also raises 23514
      const { error: badStatusErr } = await owner.client.from('tasks').insert({
        user_id: owner.id,
        project_id: sharedProjectId,
        title: 'Invalid Status Constraint Check',
        status: 'invalid_status',
      });
      assert.ok(badStatusErr);
      assert.equal(badStatusErr.code, '23514');

      try {
        // 4a. Deactivating activeMember unassigns ownerTaskId
        const { error: deactErr } = await adminMember.client
          .from('project_members')
          .update({ status: 'inactive' })
          .eq('project_id', sharedProjectId)
          .eq('user_id', activeMember.id);
        assert.equal(deactErr, null);

        const { data: unassignedAfterDeact, error: fetchDeactErr } = await owner.client
          .from('tasks')
          .select('id, assignee_id')
          .eq('id', ownerTaskId)
          .single();
        assert.equal(fetchDeactErr, null);
        assert.equal(unassignedAfterDeact.assignee_id, null);

        // 4b. Removing a member from the project also unassigns their tasks
        const { error: reactErr } = await adminMember.client
          .from('project_members')
          .update({ status: 'active' })
          .eq('project_id', sharedProjectId)
          .eq('user_id', activeMember.id);
        assert.equal(reactErr, null);

        const { data: reassigned, error: reassignErr } = await owner.client
          .from('tasks')
          .update({ assignee_id: activeMember.id })
          .eq('id', ownerTaskId)
          .select('id, assignee_id')
          .single();
        assert.equal(reassignErr, null);
        assert.equal(reassigned.assignee_id, activeMember.id);

        const { data: removedRows, error: removeErr } = await adminMember.client
          .from('project_members')
          .delete()
          .eq('project_id', sharedProjectId)
          .eq('user_id', activeMember.id)
          .select('id');
        assert.equal(removeErr, null);
        assert.equal(removedRows.length, 1);

        const { data: unassignedAfterRemove, error: fetchRemoveErr } = await owner.client
          .from('tasks')
          .select('id, assignee_id')
          .eq('id', ownerTaskId)
          .single();
        assert.equal(fetchRemoveErr, null);
        assert.equal(unassignedAfterRemove.assignee_id, null);

        // Removed member cannot read tasks and cannot be assigned
        const { data: removedMemberTasks, error: removedReadErr } = await activeMember.client
          .from('tasks')
          .select('id')
          .eq('project_id', sharedProjectId);
        assert.equal(removedReadErr, null);
        assert.equal(removedMemberTasks.length, 0);

        const { error: assignRemovedErr } = await owner.client
          .from('tasks')
          .update({ assignee_id: activeMember.id })
          .eq('id', ownerTaskId);
        assert.ok(assignRemovedErr);
        assert.equal(assignRemovedErr.code, '23514');
      } finally {
        // Restore activeMember enrollment so subsequent tests remain isolated
        await inviteAndAccept(
          owner.client,
          activeMember.client,
          sharedProjectId,
          activeMember.email,
          'member'
        );
      }
    });

    test('Group 5: Profile privacy, non-enumerating consent-based invitations & admin reactivation guard', async () => {
      // Owner cannot read outsider's profile directly (0 rows, null error)
      const { data: hiddenProfile, error: profErr } = await owner.client
        .from('profiles')
        .select('id, email')
        .eq('id', outsider.id);
      assert.equal(profErr, null);
      assert.equal(hiddenProfile.length, 0);

      // Non-admin active member cannot invite users via RPC (42501)
      const { error: memberInviteErr } = await activeMember.client.rpc(
        'add_project_member_by_email',
        {
          p_project_id: sharedProjectId,
          p_email: outsider.email,
          p_role: 'member',
        }
      );
      assert.ok(memberInviteErr);
      assert.equal(memberInviteErr.code, '42501');

      // Admin cannot invite/escalate a user to 'admin' (42501)
      const { error: adminEscalateErr } = await adminMember.client.rpc(
        'add_project_member_by_email',
        {
          p_project_id: sharedProjectId,
          p_email: outsider.email,
          p_role: 'admin',
        }
      );
      assert.ok(adminEscalateErr);
      assert.equal(adminEscalateErr.code, '42501');

      // Unregistered email returns a uniform non-enumerating response without leaking existence
      const missingEmail = `nonexistent-${makeRunId()}@example.test`;
      const { data: missingUserResp, error: missingUserErr } = await owner.client.rpc(
        'add_project_member_by_email',
        {
          p_project_id: sharedProjectId,
          p_email: missingEmail,
          p_role: 'member',
        }
      );
      assert.equal(missingUserErr, null);
      assert.equal(missingUserResp.length, 1);
      assert.equal(missingUserResp[0].project_id, sharedProjectId);
      assert.equal(missingUserResp[0].requested_role, 'member');
      assert.equal(missingUserResp[0].outcome, 'invitation_processed');
      assert.equal('user_id' in missingUserResp[0], false);
      assert.equal('member_id' in missingUserResp[0], false);
      assert.equal('full_name' in missingUserResp[0], false);
      assert.equal('email' in missingUserResp[0], false);

      // Clean up the unregistered pending invitation after verifying non-enumerating output
      const { data: missingInvRow } = await owner.client
        .from('project_invitations')
        .select('id')
        .eq('project_id', sharedProjectId)
        .eq('invited_email', missingEmail)
        .eq('status', 'pending')
        .single();
      if (missingInvRow?.id) {
        await owner.client.rpc('revoke_project_invitation', { p_invitation_id: missingInvRow.id });
      }

      // Admin CAN invite a registered user with role = 'member':
      // Response matches unregistered output, no membership/profile visibility is granted until invitee accepts
      try {
        const { data: registeredResp, error: addOkErr } = await adminMember.client.rpc(
          'add_project_member_by_email',
          {
            p_project_id: sharedProjectId,
            p_email: outsider.email,
            p_role: 'member',
          }
        );
        assert.equal(addOkErr, null);
        assert.deepEqual(registeredResp, missingUserResp);

        // Before consent: no project_members row, no project access, and no profile visibility
        const { data: preAcceptMembers, error: preMemErr } = await owner.client
          .from('project_members')
          .select('id')
          .eq('project_id', sharedProjectId)
          .eq('user_id', outsider.id);
        assert.equal(preMemErr, null);
        assert.equal(preAcceptMembers.length, 0);

        const { data: preAcceptProfile, error: preProfErr } = await owner.client
          .from('profiles')
          .select('id, full_name, email')
          .eq('id', outsider.id);
        assert.equal(preProfErr, null);
        assert.equal(preAcceptProfile.length, 0);

        // Invitee views pending invitation; a different user cannot accept it (42501)
        const { data: outsiderInv, error: invReadErr } = await outsider.client
          .from('project_invitations')
          .select('id, project_id, role, status')
          .eq('project_id', sharedProjectId)
          .eq('status', 'pending')
          .single();
        assert.equal(invReadErr, null);
        assert.equal(outsiderInv.role, 'member');

        const { error: hijackAcceptErr } = await activeMember.client.rpc(
          'respond_to_project_invitation',
          {
            p_invitation_id: outsiderInv.id,
            p_accept: true,
          }
        );
        assert.ok(hijackAcceptErr, 'Third party accepting another user invitation must fail');
        assert.equal(hijackAcceptErr.code, '42501');

        // Invitee explicitly accepts the invitation
        const { data: acceptResp, error: acceptErr } = await outsider.client.rpc(
          'respond_to_project_invitation',
          {
            p_invitation_id: outsiderInv.id,
            p_accept: true,
          }
        );
        assert.equal(acceptErr, null);
        assert.equal(acceptResp[0].status, 'accepted');
        assert.equal(acceptResp[0].role, 'member');

        const { data: enrolledRow, error: enrolledErr } = await owner.client
          .from('project_members')
          .select('user_id, role, status')
          .eq('project_id', sharedProjectId)
          .eq('user_id', outsider.id)
          .single();
        assert.equal(enrolledErr, null);
        assert.equal(enrolledRow.user_id, outsider.id);
        assert.equal(enrolledRow.role, 'member');
        assert.equal(enrolledRow.status, 'active');
      } finally {
        await adminMember.client
          .from('project_members')
          .delete()
          .eq('project_id', sharedProjectId)
          .eq('user_id', outsider.id);
      }

      // Invitee declining an invitation creates no membership; revoked invitations cannot be accepted
      const { error: declineInviteErr } = await owner.client.rpc('add_project_member_by_email', {
        p_project_id: sharedProjectId,
        p_email: outsider.email,
        p_role: 'member',
      });
      assert.equal(declineInviteErr, null);

      const { data: declineRow, error: fetchDeclineErr } = await outsider.client
        .from('project_invitations')
        .select('id')
        .eq('project_id', sharedProjectId)
        .eq('status', 'pending')
        .single();
      assert.equal(fetchDeclineErr, null);

      const { data: declinedResp, error: declineErr } = await outsider.client.rpc(
        'respond_to_project_invitation',
        {
          p_invitation_id: declineRow.id,
          p_accept: false,
        }
      );
      assert.equal(declineErr, null);
      assert.equal(declinedResp[0].status, 'declined');

      const { data: afterDeclineMembers } = await owner.client
        .from('project_members')
        .select('id')
        .eq('project_id', sharedProjectId)
        .eq('user_id', outsider.id);
      assert.equal(afterDeclineMembers.length, 0);

      const { error: revInviteErr } = await owner.client.rpc('add_project_member_by_email', {
        p_project_id: sharedProjectId,
        p_email: outsider.email,
        p_role: 'member',
      });
      assert.equal(revInviteErr, null);

      const { data: revRow } = await outsider.client
        .from('project_invitations')
        .select('id')
        .eq('project_id', sharedProjectId)
        .eq('status', 'pending')
        .single();
      const { data: revokedResp, error: revokeErr } = await owner.client.rpc(
        'revoke_project_invitation',
        { p_invitation_id: revRow.id }
      );
      assert.equal(revokeErr, null);
      assert.equal(revokedResp[0].status, 'revoked');

      const { error: acceptRevokedErr } = await outsider.client.rpc(
        'respond_to_project_invitation',
        {
          p_invitation_id: revRow.id,
          p_accept: true,
        }
      );
      assert.ok(acceptRevokedErr);
      assert.equal(acceptRevokedErr.code, '42501');

      // Admin CANNOT reactivate an inactive admin via RPC or direct UPDATE; only the project owner can
      try {
        await inviteAndAccept(owner.client, outsider.client, sharedProjectId, outsider.email, 'admin');

        const { error: deactAdminErr } = await owner.client
          .from('project_members')
          .update({ status: 'inactive' })
          .eq('project_id', sharedProjectId)
          .eq('user_id', outsider.id);
        assert.equal(deactAdminErr, null);

        const { error: adminReactivateRpcErr } = await adminMember.client.rpc(
          'add_project_member_by_email',
          {
            p_project_id: sharedProjectId,
            p_email: outsider.email,
            p_role: 'member',
          }
        );
        assert.ok(adminReactivateRpcErr, 'Admin reactivating an inactive admin via RPC must fail');
        assert.equal(adminReactivateRpcErr.code, '42501');

        const { data: adminReactivateUpdRows, error: adminReactivateUpdErr } =
          await adminMember.client
            .from('project_members')
            .update({ status: 'active' })
            .eq('project_id', sharedProjectId)
            .eq('user_id', outsider.id)
            .select('id');
        assert.equal(adminReactivateUpdErr, null);
        assert.equal(adminReactivateUpdRows.length, 0);

        const { data: stillInactiveAdmin, error: checkInactiveErr } = await owner.client
          .from('project_members')
          .select('role, status')
          .eq('project_id', sharedProjectId)
          .eq('user_id', outsider.id)
          .single();
        assert.equal(checkInactiveErr, null);
        assert.equal(stillInactiveAdmin.role, 'admin');
        assert.equal(stillInactiveAdmin.status, 'inactive');

        // Project owner CAN reactivate the inactive admin
        const { error: ownerReactivateErr } = await owner.client
          .from('project_members')
          .update({ status: 'active' })
          .eq('project_id', sharedProjectId)
          .eq('user_id', outsider.id);
        assert.equal(ownerReactivateErr, null);

        const { data: reactivatedAdmin, error: checkReactivatedErr } = await owner.client
          .from('project_members')
          .select('role, status')
          .eq('project_id', sharedProjectId)
          .eq('user_id', outsider.id)
          .single();
        assert.equal(checkReactivatedErr, null);
        assert.equal(reactivatedAdmin.role, 'admin');
        assert.equal(reactivatedAdmin.status, 'active');
      } finally {
        await owner.client
          .from('project_members')
          .delete()
          .eq('project_id', sharedProjectId)
          .eq('user_id', outsider.id);
      }
    });

    test('Group 6: Ownership immutability, project deletion cascade, backfill integrity & profile sync', async () => {
      // 6a. Profiles trigger populated full_name and email on signup
      const { data: myProfile, error: myProfErr } = await owner.client
        .from('profiles')
        .select('id, full_name, email')
        .eq('id', owner.id)
        .single();
      assert.equal(myProfErr, null);
      assert.equal(myProfile.email, owner.email);
      assert.equal(myProfile.full_name, owner.fullName);

      // 6b. Ownership cannot be transferred through ordinary UPDATE on projects (42501)
      const { error: transferErr } = await owner.client
        .from('projects')
        .update({ owner_id: activeMember.id })
        .eq('id', sharedProjectId);
      assert.ok(transferErr);
      assert.equal(transferErr.code, '42501');

      // 6c. Project deletion cascades related project_members and tasks
      const { data: disposableProj, error: dispErr } = await owner.client
        .from('projects')
        .insert({
          owner_id: owner.id,
          name: `Disposable ${makeRunId()}`,
        })
        .select()
        .single();
      if (disposableProj?.id) {
        createdProjectIds.push(disposableProj.id);
      }
      assert.equal(dispErr, null);
      assert.ok(disposableProj?.id);

      await inviteAndAccept(
        owner.client,
        activeMember.client,
        disposableProj.id,
        activeMember.email,
        'member'
      );

      const { data: disposableTask, error: dispTaskErr } = await owner.client
        .from('tasks')
        .insert({
          user_id: owner.id,
          project_id: disposableProj.id,
          assignee_id: activeMember.id,
          title: 'Cascade Delete Verification Task',
          status: 'todo',
          priority: 'medium',
        })
        .select('id')
        .single();
      assert.equal(dispTaskErr, null);
      assert.ok(disposableTask?.id);

      const { data: delProj, error: delProjErr } = await owner.client
        .from('projects')
        .delete()
        .eq('id', disposableProj.id)
        .select('id');
      assert.equal(delProjErr, null);
      assert.equal(delProj.length, 1);

      const { data: remainingProjMembers, error: remMembersErr } = await adminClient
        .from('project_members')
        .select('id')
        .eq('project_id', disposableProj.id);
      assert.equal(remMembersErr, null);
      assert.equal(remainingProjMembers.length, 0);

      const { data: remainingProjTasks, error: remTasksErr } = await adminClient
        .from('tasks')
        .select('id')
        .eq('project_id', disposableProj.id);
      assert.equal(remTasksErr, null);
      assert.equal(remainingProjTasks.length, 0);

      // 6d. Migration backfill integrity, Phase 1 compatibility fallback & Personal Workspace protections
      const { data: nullProjectTasks, error: nullProjErr } = await adminClient
        .from('tasks')
        .select('id')
        .is('project_id', null);
      assert.equal(nullProjErr, null);
      assert.equal(nullProjectTasks.length, 0, 'Every task must have a non-null project_id');

      // Locate owner's dedicated Personal Workspace (created automatically with is_personal = true)
      const { data: ownerPersonalWs, error: ownerPwErr } = await owner.client
        .from('projects')
        .select('id, owner_id, name, is_personal')
        .eq('owner_id', owner.id)
        .eq('is_personal', true)
        .single();
      assert.equal(ownerPwErr, null);
      assert.equal(ownerPersonalWs.is_personal, true);

      // Phase 1 clients omitting project_id (or sending project_id: null) are assigned to caller's Personal Workspace
      const createdFallbackTaskIds = [];
      try {
        const { data: omittedProjTask, error: omittedProjErr } = await owner.client
          .from('tasks')
          .insert({
            user_id: owner.id,
            title: 'Phase 1 Client Omitted Project ID',
          })
          .select('id, user_id, project_id')
          .single();
        assert.equal(omittedProjErr, null);
        createdFallbackTaskIds.push(omittedProjTask.id);
        assert.equal(omittedProjTask.user_id, owner.id);
        assert.equal(omittedProjTask.project_id, ownerPersonalWs.id);

        const { data: nullProjTask, error: nullProjInsertErr } = await owner.client
          .from('tasks')
          .insert({
            user_id: owner.id,
            project_id: null,
            title: 'Phase 1 Client Null Project ID',
          })
          .select('id, user_id, project_id')
          .single();
        assert.equal(nullProjInsertErr, null);
        createdFallbackTaskIds.push(nullProjTask.id);
        assert.equal(nullProjTask.user_id, owner.id);
        assert.equal(nullProjTask.project_id, ownerPersonalWs.id);

        // Spoofing another user's user_id with omitted/null project_id is rejected (42501)
        const { error: spoofFallbackErr } = await activeMember.client.from('tasks').insert({
          user_id: owner.id,
          title: 'Spoofed Creator With Fallback Must Fail',
        });
        assert.ok(spoofFallbackErr, 'Spoofing user_id on Phase 1 fallback insert must fail');
        assert.equal(spoofFallbackErr.code, '42501');

        const { error: spoofNullFallbackErr } = await activeMember.client.from('tasks').insert({
          user_id: owner.id,
          project_id: null,
          title: 'Spoofed Creator With Null Project Must Fail',
        });
        assert.ok(spoofNullFallbackErr);
        assert.equal(spoofNullFallbackErr.code, '42501');
      } finally {
        for (const tempTaskId of createdFallbackTaskIds) {
          await owner.client.from('tasks').delete().eq('id', tempTaskId);
        }
      }

      // Personal Workspace cannot be deleted (RLS returns 0 rows; adminClient blocked by trigger 42501),
      // cannot have is_personal forged/toggled, and can be safely renamed without allowing duplicates
      const { data: clientDelPersonalRows, error: clientDelPersonalErr } = await owner.client
        .from('projects')
        .delete()
        .eq('id', ownerPersonalWs.id)
        .select('id');
      assert.equal(clientDelPersonalErr, null);
      assert.equal(clientDelPersonalRows.length, 0);

      const { error: adminDelPersonalErr } = await adminClient
        .from('projects')
        .delete()
        .eq('id', ownerPersonalWs.id);
      assert.ok(adminDelPersonalErr, 'Personal workspace cannot be deleted while profile exists');
      assert.equal(adminDelPersonalErr.code, '42501');

      const { error: forgePersonalInsertErr } = await owner.client.from('projects').insert({
        owner_id: owner.id,
        name: 'Forged Personal',
        is_personal: true,
      });
      assert.ok(forgePersonalInsertErr);
      assert.equal(forgePersonalInsertErr.code, '42501');

      const { error: togglePersonalErr } = await owner.client
        .from('projects')
        .update({ is_personal: false })
        .eq('id', ownerPersonalWs.id);
      assert.ok(togglePersonalErr);
      assert.equal(togglePersonalErr.code, '42501');

      try {
        const { data: renamedWs, error: renameWsErr } = await owner.client
          .from('projects')
          .update({ name: 'Renamed Personal Workspace' })
          .eq('id', ownerPersonalWs.id)
          .select('id, name, is_personal')
          .single();
        assert.equal(renameWsErr, null);
        assert.equal(renamedWs.name, 'Renamed Personal Workspace');
        assert.equal(renamedWs.is_personal, true);

        const { error: dupAfterRenameErr } = await adminClient.from('projects').insert({
          owner_id: owner.id,
          name: 'Personal Workspace',
          is_personal: true,
        });
        assert.ok(dupAfterRenameErr, 'Duplicate is_personal workspace must fail even after rename');
        assert.equal(dupAfterRenameErr.code, '23505');
      } finally {
        await owner.client
          .from('projects')
          .update({ name: 'Personal Workspace' })
          .eq('id', ownerPersonalWs.id);
      }

      // Verify every new/migrated user (including zero-task users) has one is_personal workspace
      // with owner membership, preserved task user_id, and separation from non-personal projects
      const { data: personalWorkspaces, error: pwErr } = await adminClient
        .from('projects')
        .select('id, owner_id, name, is_personal')
        .eq('is_personal', true);
      assert.equal(pwErr, null);

      const personalWorkspaceCountByOwner = new Map();
      for (const workspace of personalWorkspaces) {
        personalWorkspaceCountByOwner.set(
          workspace.owner_id,
          (personalWorkspaceCountByOwner.get(workspace.owner_id) || 0) + 1
        );

        const { data: ownerMembership, error: omErr } = await adminClient
          .from('project_members')
          .select('role, status')
          .eq('project_id', workspace.id)
          .eq('user_id', workspace.owner_id)
          .single();
        assert.equal(omErr, null);
        assert.equal(ownerMembership.role, 'owner');
        assert.equal(ownerMembership.status, 'active');

        const { data: wsTasks, error: wsTasksErr } = await adminClient
          .from('tasks')
          .select('id, user_id, project_id')
          .eq('project_id', workspace.id);
        assert.equal(wsTasksErr, null);

        for (const wsTask of wsTasks) {
          assert.equal(wsTask.project_id, workspace.id);
          assert.ok(wsTask.user_id, 'Migrated task must preserve original user_id');
        }

        const { data: nonPersonalProjects, error: npErr } = await adminClient
          .from('projects')
          .select('id, name, is_personal')
          .eq('owner_id', workspace.owner_id)
          .eq('is_personal', false);
        assert.equal(npErr, null);
        if (nonPersonalProjects.length > 0) {
          assert.ok(
            nonPersonalProjects.every((np) => np.id !== workspace.id),
            'Dedicated Personal Workspace must be distinct from non-personal projects'
          );
        }
      }

      for (const testUserId of [
        owner.id,
        adminMember.id,
        activeMember.id,
        inactiveMember.id,
        outsider.id,
      ]) {
        assert.equal(
          personalWorkspaceCountByOwner.get(testUserId),
          1,
          `Every user including zero-task users must have exactly one Personal Workspace (${testUserId})`
        );
      }

      for (const [wsOwnerId, count] of personalWorkspaceCountByOwner.entries()) {
        assert.equal(
          count,
          1,
          `Backfill/trigger must create at most one Personal Workspace per owner (${wsOwnerId})`
        );
      }

      // If credentials for a pre-migration user are supplied (including one who already had
      // non-personal projects), verify real JWT SELECT access and Personal Workspace backfill
      if (PRE_MIGRATION_USER_EMAIL && PRE_MIGRATION_USER_PASSWORD) {
        const preMigClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: preSignIn, error: preSignInErr } =
          await preMigClient.auth.signInWithPassword({
            email: PRE_MIGRATION_USER_EMAIL,
            password: PRE_MIGRATION_USER_PASSWORD,
          });
        assert.equal(preSignInErr, null);
        const preUserId = preSignIn.user.id;

        const { data: prePersonalWs, error: preWsErr } = await preMigClient
          .from('projects')
          .select('id, owner_id, name, is_personal')
          .eq('owner_id', preUserId)
          .eq('is_personal', true)
          .single();
        assert.equal(preWsErr, null);
        assert.equal(prePersonalWs.owner_id, preUserId);

        const { data: preTasks, error: preTasksErr } = await preMigClient
          .from('tasks')
          .select('id, user_id, project_id')
          .eq('user_id', preUserId);
        assert.equal(preTasksErr, null);
        assert.ok(preTasks.length > 0, 'Pre-migration user should still read their migrated tasks');
        assert.ok(
          preTasks.some((t) => t.project_id === prePersonalWs.id),
          'Pre-migration user tasks must be backfilled into their dedicated Personal Workspace'
        );

        for (const task of preTasks) {
          assert.equal(task.user_id, preUserId);
          assert.ok(task.project_id);
        }
      }
    });

    test('Group 7: Profile email protection, membership identity immutability, cross-project task move denial & private helper isolation', async () => {
      // 7a. Authenticated users cannot directly change profiles.email, but can update own full_name
      const { error: directEmailErr } = await activeMember.client
        .from('profiles')
        .update({ email: `hijack-${makeRunId()}@example.test` })
        .eq('id', activeMember.id);
      assert.ok(directEmailErr, 'Direct update to profiles.email must fail');
      assert.equal(directEmailErr.code, '42501');

      const { error: mixedEmailErr } = await activeMember.client
        .from('profiles')
        .update({
          full_name: 'Should Not Persist',
          email: `hijack-mixed-${makeRunId()}@example.test`,
        })
        .eq('id', activeMember.id);
      assert.ok(mixedEmailErr, 'Update including profiles.email must fail');
      assert.equal(mixedEmailErr.code, '42501');

      try {
        const { data: updatedProfile, error: nameUpdateErr } = await activeMember.client
          .from('profiles')
          .update({ full_name: 'Updated Active Member' })
          .eq('id', activeMember.id)
          .select('id, full_name, email')
          .single();
        assert.equal(nameUpdateErr, null);
        assert.equal(updatedProfile.full_name, 'Updated Active Member');
        assert.equal(updatedProfile.email, activeMember.email);
      } finally {
        await activeMember.client
          .from('profiles')
          .update({ full_name: activeMember.fullName })
          .eq('id', activeMember.id);
      }

      // Trusted auth.users email sync continues to synchronize public.profiles.email
      const syncedTempEmail = `synced-${makeRunId()}@example.test`;
      try {
        const { error: authSyncErr } = await adminClient.auth.admin.updateUserById(outsider.id, {
          email: syncedTempEmail,
          email_confirm: true,
        });
        assert.equal(authSyncErr, null);

        const { data: syncedProfile, error: fetchSyncedErr } = await outsider.client
          .from('profiles')
          .select('email')
          .eq('id', outsider.id)
          .single();
        assert.equal(fetchSyncedErr, null);
        assert.equal(syncedProfile.email, syncedTempEmail);
      } finally {
        await adminClient.auth.admin.updateUserById(outsider.id, {
          email: outsider.email,
          email_confirm: true,
        });
      }

      // 7b. Second project setup for identity immutability & cross-project task movement checks
      const { data: secondProject, error: secondProjErr } = await owner.client
        .from('projects')
        .insert({
          owner_id: owner.id,
          name: `Secondary Project ${makeRunId()}`,
        })
        .select()
        .single();
      if (secondProject?.id) {
        createdProjectIds.push(secondProject.id);
      }
      assert.equal(secondProjErr, null);

      await inviteAndAccept(
        owner.client,
        activeMember.client,
        secondProject.id,
        activeMember.email,
        'member'
      );

      // 7c. project_members.project_id and project_members.user_id cannot be changed via ordinary UPDATE
      const { error: adminSwapUserErr } = await adminMember.client
        .from('project_members')
        .update({ user_id: outsider.id })
        .eq('project_id', sharedProjectId)
        .eq('user_id', activeMember.id);
      assert.ok(adminSwapUserErr, 'Admin changing project_members.user_id must fail');
      assert.equal(adminSwapUserErr.code, '42501');

      const { error: ownerSwapUserErr } = await owner.client
        .from('project_members')
        .update({ user_id: outsider.id })
        .eq('project_id', sharedProjectId)
        .eq('user_id', activeMember.id);
      assert.ok(ownerSwapUserErr, 'Owner changing project_members.user_id must fail');
      assert.equal(ownerSwapUserErr.code, '42501');

      const { error: ownerMoveProjErr } = await owner.client
        .from('project_members')
        .update({ project_id: secondProject.id })
        .eq('project_id', sharedProjectId)
        .eq('user_id', activeMember.id);
      assert.ok(ownerMoveProjErr, 'Changing project_members.project_id must fail');
      assert.equal(ownerMoveProjErr.code, '42501');

      // 7d. Task cannot be moved between projects by an ordinary member (or owner) via UPDATE
      const { error: memberMoveTaskErr } = await activeMember.client
        .from('tasks')
        .update({ project_id: secondProject.id })
        .eq('id', memberTaskId);
      assert.ok(memberMoveTaskErr, 'Ordinary member moving task across projects must fail');
      assert.equal(memberMoveTaskErr.code, '42501');

      const { error: ownerMoveTaskErr } = await owner.client
        .from('tasks')
        .update({ project_id: secondProject.id })
        .eq('id', ownerTaskId);
      assert.ok(ownerMoveTaskErr, 'Standard task update changing project_id must fail');
      assert.equal(ownerMoveTaskErr.code, '42501');

      const { data: verifiedTaskProject, error: verifyTaskProjErr } = await activeMember.client
        .from('tasks')
        .select('project_id')
        .eq('id', memberTaskId)
        .single();
      assert.equal(verifyTaskProjErr, null);
      assert.equal(verifiedTaskProject.project_id, sharedProjectId);

      // 7e. Authenticated users cannot use private helpers to probe arbitrary user IDs
      const probeAttempts = [
        outsider.client.schema('private').rpc('is_project_owner', {
          p_project_id: sharedProjectId,
          p_user_id: owner.id,
        }),
        outsider.client.schema('private').rpc('is_active_project_member', {
          p_project_id: sharedProjectId,
          p_user_id: activeMember.id,
        }),
        outsider.client.schema('private').rpc('is_project_admin_or_owner', {
          p_project_id: sharedProjectId,
          p_user_id: adminMember.id,
        }),
        outsider.client.schema('private').rpc('shares_active_project_with', {
          p_other_user_id: owner.id,
          p_user_id: activeMember.id,
        }),
        outsider.client.schema('private').rpc('is_user_project_owner', {
          p_project_id: sharedProjectId,
          p_user_id: owner.id,
        }),
        outsider.client.schema('private').rpc('is_user_active_project_member', {
          p_project_id: sharedProjectId,
          p_user_id: activeMember.id,
        }),
        outsider.client.schema('private').rpc('is_user_project_admin_or_owner', {
          p_project_id: sharedProjectId,
          p_user_id: adminMember.id,
        }),
      ];

      const probeResults = await Promise.all(probeAttempts);
      for (const { data: probeData, error: probeErr } of probeResults) {
        assert.ok(probeErr, 'Authenticated caller must not be able to probe private helpers');
        assert.equal(probeData, null);
      }

      const { data: canAssignData, error: canAssignErr } = await outsider.client
        .schema('private')
        .rpc('can_assign_project_member', {
          p_project_id: sharedProjectId,
          p_assignee_id: activeMember.id,
        });
      assert.ok(
        canAssignErr || canAssignData === false,
        'Outsider must not be able to probe project membership via can_assign_project_member'
      );
    });
  }
);
