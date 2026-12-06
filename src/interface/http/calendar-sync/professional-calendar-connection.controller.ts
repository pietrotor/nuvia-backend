import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { DisconnectProfessionalCalendarConnectionUseCase } from '@application/calendar-sync/use-cases/disconnect-professional-calendar-connection.use-case';
import { GetProfessionalCalendarConnectionUseCase } from '@application/calendar-sync/use-cases/get-professional-calendar-connection.use-case';
import { StartProfessionalCalendarConnectionUseCase } from '@application/calendar-sync/use-cases/start-professional-calendar-connection.use-case';
import { Permission } from '@domain/users/value-objects/permission.vo';
import { Auth } from '@interface/http/common/decorators/auth.decorator';
import {
  ProfessionalCalendarConnectionResponseDto,
  StartCalendarConnectionResponseDto,
} from './dto/professional-calendar-connection-response.dto';

@ApiTags('Professionals')
@ApiBearerAuth()
@Controller('professionals/:professionalId/calendar-connection')
export class ProfessionalCalendarConnectionController {
  constructor(
    private readonly getConnection: GetProfessionalCalendarConnectionUseCase,
    private readonly startConnection: StartProfessionalCalendarConnectionUseCase,
    private readonly disconnect: DisconnectProfessionalCalendarConnectionUseCase,
  ) {}

  @Get()
  @Auth(Permission.PROFESSIONALS_READ)
  @ApiOperation({
    summary: 'Gets the Google Calendar connection of a professional',
  })
  @ApiResponse({ status: 200, type: ProfessionalCalendarConnectionResponseDto })
  async find(
    @Param('professionalId', ParseUUIDPipe) professionalId: string,
  ): Promise<ProfessionalCalendarConnectionResponseDto> {
    return ProfessionalCalendarConnectionResponseDto.from(
      await this.getConnection.execute(professionalId),
    );
  }

  @Post()
  @Auth(Permission.PROFESSIONALS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Starts connecting a professional Google Calendar',
    description:
      'Returns the Google consent URL. Connecting again replaces the saved access.',
  })
  @ApiResponse({ status: 200, type: StartCalendarConnectionResponseDto })
  async start(
    @Param('professionalId', ParseUUIDPipe) professionalId: string,
  ): Promise<StartCalendarConnectionResponseDto> {
    return this.startConnection.execute(professionalId);
  }

  @Delete()
  @Auth(Permission.PROFESSIONALS_WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Disconnects the Google Calendar of a professional',
    description:
      'The connection moves to revoked and is kept as history. Events already written stay in the calendar.',
  })
  @ApiResponse({ status: 204 })
  async remove(
    @Param('professionalId', ParseUUIDPipe) professionalId: string,
  ): Promise<void> {
    await this.disconnect.execute(professionalId);
  }
}
