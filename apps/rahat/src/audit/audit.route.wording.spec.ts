import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { routeActionInfo } from './audit.context';
import { ROUTE_WORDING } from './audit.route.wording';

const routesOf = (controller: any): string[] => {
  const base = Reflect.getMetadata(PATH_METADATA, controller);
  return Object.getOwnPropertyNames(controller.prototype).flatMap((name) => {
    const fn = controller.prototype[name];
    const path = Reflect.getMetadata(PATH_METADATA, fn);
    if (typeof path !== 'string') return [];
    const full = `/${base}/${path}`.replace(/\/+/g, '/').replace(/\/$/, '');
    return [`${RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn)]} ${full}`];
  });
};

describe('route wording', () => {
  it('only words routes that exist', () => {
    const real = new Set(
      [
        require('@rumsan/user/lib/auths/auths.controller').AuthsController,
        require('@rumsan/user/lib/users/users.controller').UsersController,
        require('@rumsan/user/lib/roles/roles.controller').RolesController,
        require('../beneficiary/beneficiary.controller').BeneficiaryController,
        require('../vendors/vendors.controller').VendorsController,
      ].flatMap(routesOf)
    );
    expect(Object.keys(ROUTE_WORDING).filter((k) => !real.has(k))).toEqual([]);
  });

  it('applies wording with or without a handler', () => {
    const info = routeActionInfo({ method: 'POST', routePath: '/v1/auth/login/password' });
    expect(info).toMatchObject({
      actionLabel: 'Logged in with password',
      summaryTemplate: '{user_name} logged in using a password',
      attemptTemplate: 'log in using a password',
    });
  });

  const info = (routePath: string, body: any = {}, method = 'POST') => routeActionInfo({ method, routePath, body });

  it('tells removing a vendor from a project apart from removing the vendor', () => {
    const path = '/v1/vendors/remove/:vendorId';
    expect(info(path, {}, 'PATCH')).toMatchObject({
      summaryTemplate: '{user_name} removed vendor {params.vendorId}',
      projectId: null,
    });
    expect(info(path, { projectId: 'p1' }, 'PATCH')).toMatchObject({
      summaryTemplate: '{user_name} removed vendor {params.vendorId} from project {projectName|body.projectId}',
      attemptTemplate: 'remove a vendor from a project',
      projectId: 'p1',
    });
  });

  it('does not claim an import finished when it was only queued or staged', () => {
    expect(info('/v1/beneficiaries/upload-queue').summaryTemplate).toBe(
      '{user_name} started an import of beneficiaries from a file'
    );
    expect(info('/v1/beneficiaries/import-temp').summaryTemplate).toBe(
      '{user_name} started importing beneficiaries from a temporary group'
    );
    expect(info('/v1/beneficiaries/import-tools').summaryTemplate).toBe(
      '{user_name} sent beneficiaries from the Community Tool to a temporary group'
    );
  });

  it('shows the new id when a user is created without a name', () => {
    expect(info('/v1/users').summaryTemplate).toBe('{user_name} created user {body.name|resultRef}');
  });
});
