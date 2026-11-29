from django.db import migrations, models
import bids.models


class Migration(migrations.Migration):
    dependencies = [
        ('bids', '0034_bidsettings_bvrate_bidsettings_cvrate'),
    ]

    operations = [
        migrations.AddField(
            model_name='bidsettings',
            name='intendedUses',
            field=models.JSONField(default=bids.models.default_intended_uses),
        ),
    ]
