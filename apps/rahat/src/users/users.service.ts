import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ClientProxy } from '@nestjs/microservices';
import { MS_TIMEOUT, SharedAuthJobs } from '@rahataid/sdk';
import { CreateUserDto, ListUserDto } from '@rumsan/extensions/dtos';
import { PrismaService } from '@rumsan/prisma';
import { UsersService as RSUserService } from '@rumsan/user';
import { AUTH_SERVICE_CLIENT } from '@rumsan/user/ability/ms-rpc-auth';
import { firstValueFrom, timeout } from 'rxjs';
import { NotificationService } from '../notification/notification.service';
import { WalletService } from '../wallet/wallet.service';

@Injectable()
export class UsersService extends RSUserService {
  constructor(
    protected readonly prisma: PrismaService,
    protected readonly eventEmitter: EventEmitter2,
    // The parent keeps its own copy private, so keep one here too
    @Inject(AUTH_SERVICE_CLIENT) private readonly sharedAuthClient: ClientProxy,
    protected readonly walletService: WalletService,
    protected readonly notificationService: NotificationService
  ) {
    super(prisma, eventEmitter, sharedAuthClient);
  }

  /**
   * The current user's ability rules from shared-auth: global roles only, or
   * global + that project's roles when projectId is given.
   */
  async getMyAbilities(userId: number, projectId?: string) {
    return firstValueFrom(
      this.sharedAuthClient
        .send({ cmd: SharedAuthJobs.GET_USER_RULES }, { userId, projectId })
        .pipe(timeout(MS_TIMEOUT))
    );
  }

  // TODO: Multi-chain support - Currently uses instance's configured chain
  // Future: Allow chain selection per user
  async create(userData: CreateUserDto) {

    try {
      // Use wallet service's configured chain (single-chain per instance)
      // No need to specify chain - wallet service will use its detected chain type
      const randomWallet = await this.walletService.createWallet();
      userData.wallet = randomWallet.address;

      const res = super.create(userData);
      await this.notificationService.createNotification({
        title: "User has been added",
        description: `A new user has been added Name: ${userData.name}`,
        group: "User Management"
      })
      return res
    } catch (error) {
      console.error('Error creating user wallet:', error);
      throw error;
    }
  }

  async getWallets(dto: ListUserDto) {
    const userListData = await super.list(dto);
    const wallets = userListData.data.map((user) => {
      return {
        name: user.name,
        wallet: user.wallet,
        // TODO: Multi-chain support - Add chain type detection
        // chainType: this.detectChainFromWallet(user.wallet)
      };
    });
    return wallets;
  }

  // TODO: Multi-chain support - Helper method for future use
  // private detectChainFromWallet(walletAddress: string): string {
  //   if (walletAddress?.startsWith('0x') && walletAddress.length === 42) {
  //     return 'evm';
  //   }
  //   if (walletAddress?.length === 56 && walletAddress.startsWith('G')) {
  //     return 'stellar';
  //   }
  //   return 'unknown';
  // }
  async getUserStats(_dto: ListUserDto) {

    const genderCounts = await this.prisma.user.groupBy({
      by: ['gender'],
      where: { deletedAt: null },
      _count: {
        _all: true,
      },

    });
    const countsByGender = {
      MALE: 0,
      FEMALE: 0,
      OTHER: 0,
      UNKNOWN: 0,
    };
    for (const group of genderCounts) {
      countsByGender[group.gender] = group._count._all;
    }

    return {
      totalCounts: Object.values(countsByGender).reduce((total, count) => total + count, 0),
      genderStats: countsByGender,
    };

  }
}
