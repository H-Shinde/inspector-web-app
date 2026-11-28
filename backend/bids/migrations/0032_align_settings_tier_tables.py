from django.db import migrations

TABLES = {'inspection': [['10.00', '11.00', '12.00', '13.00', '14.00'], ['20.00', '21.00', '22.00', '23.00', '24.00'], ['30.00', '31.00', '32.00', '33.00', '34.00'], ['40.00', '41.00', '42.00', '43.00', '44.00'], ['50.00', '51.00', '52.00', '53.00', '54.00']], 'nonAppraisedInspection': [['1.00', '2.00', '3.00', '4.00', '5.00'], ['2.00', '3.00', '4.00', '5.00', '6.00'], ['3.00', '4.00', '5.00', '6.00', '7.00'], ['4.00', '5.00', '6.00', '7.00', '8.00'], ['5.00', '6.00', '7.00', '8.00', '9.00']], 'appraisal': [['5.00', '6.00', '7.00', '8.00', '9.00'], ['6.00', '7.00', '8.00', '9.00', '10.00'], ['7.00', '8.00', '9.00', '10.00', '11.00'], ['8.00', '9.00', '10.00', '11.00', '12.00'], ['9.00', '10.00', '11.00', '12.00', '13.00']]}


def align_settings(apps, schema_editor):
    # Update current Settings only. Existing bid snapshots retain their rates.
    Settings = apps.get_model('bids', 'BidSettings')
    Settings.objects.update(tierRates=TABLES, appraisalTierRates=TABLES['appraisal'])


class Migration(migrations.Migration):
    dependencies = [('bids', '0031_inspector_termsacceptedat_and_more')]
    operations = [migrations.RunPython(align_settings, migrations.RunPython.noop)]
